import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Cell,
  ReferenceDot,
} from 'recharts'
import './App.css'

const DEFAULTS = {
  beta: 0.3,
  gamma: 0.1,
  initialInfected: 10,
  population: 1000,
  simSpeed: 1,
}

const SCENARIOS = [
  { label: 'Базовый сценарий', beta: 0.3, gamma: 0.1 },
  { label: 'Высокая заразность', beta: 0.7, gamma: 0.1 },
  { label: 'Быстрое выздоровление', beta: 0.3, gamma: 0.3 },
  { label: 'Пандемия', beta: 0.5, gamma: 0.05 },
]

const COLORS = {
  S: '#23d18b',
  I: '#ff5b7d',
  R: '#4ea5ff',
}

function toPoint(day, S, I, R) {
  return { day, S, I, R }
}

function App() {
  const [beta, setBeta] = useState(DEFAULTS.beta)
  const [gamma, setGamma] = useState(DEFAULTS.gamma)
  const [initialInfected, setInitialInfected] = useState(DEFAULTS.initialInfected)
  const [population, setPopulation] = useState(DEFAULTS.population)
  const [simSpeed, setSimSpeed] = useState(DEFAULTS.simSpeed)
  const [isRunning, setIsRunning] = useState(true)
  const [history, setHistory] = useState([
    toPoint(0, DEFAULTS.population - DEFAULTS.initialInfected, DEFAULTS.initialInfected, 0),
  ])
  const [timelineIndex, setTimelineIndex] = useState(null)

  const stateRef = useRef({
    day: 0,
    S: DEFAULTS.population - DEFAULTS.initialInfected,
    I: DEFAULTS.initialInfected,
    R: 0,
  })
  const rafRef = useRef(0)
  const lastTsRef = useRef(0)
  const sampleAccRef = useRef(0)

  const resetSimulation = (nextPopulation = population, nextI0 = initialInfected) => {
    const safeI0 = Math.min(nextI0, nextPopulation)
    const S0 = nextPopulation - safeI0
    const I0 = safeI0
    const R0 = 0

    stateRef.current = { day: 0, S: S0, I: I0, R: R0 }
    setHistory([toPoint(0, S0, I0, R0)])
    setTimelineIndex(null)
  }

  const applyScenario = (scenario) => {
    setBeta(scenario.beta)
    setGamma(scenario.gamma)
    setIsRunning(true)
    resetSimulation(population, initialInfected)
  }

  useEffect(() => {
    setIsRunning(true)
  }, [])

  useEffect(() => {
    const stepSimulation = (ts) => {
      if (!lastTsRef.current) lastTsRef.current = ts
      const elapsedSec = (ts - lastTsRef.current) / 1000
      lastTsRef.current = ts

      if (isRunning) {
        // 1 real second = 1 day at speed 1x
        const dt = Math.min(elapsedSec, 0.1) * simSpeed
        sampleAccRef.current += dt

        let { S, I, R, day } = stateRef.current
        const N = population

        // Euler integration for SIR ODE system
        const dS = (-beta * S * I) / N
        const dI = (beta * S * I) / N - gamma * I
        const dR = gamma * I

        S = Math.max(0, S + dS * dt)
        I = Math.max(0, I + dI * dt)
        R = Math.max(0, R + dR * dt)
        day += dt

        const sum = S + I + R
        if (sum > 0) {
          const k = N / sum
          S *= k
          I *= k
          R *= k
        }

        stateRef.current = { S, I, R, day }

        if (sampleAccRef.current >= 0.2) {
          sampleAccRef.current = 0
          setHistory((prev) => [...prev, toPoint(Number(day.toFixed(2)), S, I, R)])
        }
      }

      rafRef.current = requestAnimationFrame(stepSimulation)
    }

    rafRef.current = requestAnimationFrame(stepSimulation)
    return () => {
      cancelAnimationFrame(rafRef.current)
      lastTsRef.current = 0
    }
  }, [beta, gamma, isRunning, population, simSpeed])

  const effectiveIndex = timelineIndex === null ? history.length - 1 : timelineIndex
  const current = history[Math.max(0, effectiveIndex)] ?? history[history.length - 1]
  const reproduction = beta / gamma

  const peak = useMemo(() => {
    if (history.length === 0) return { I: 0, day: 0 }
    return history.reduce((max, p) => (p.I > max.I ? p : max), history[0])
  }, [history])

  const pieData = useMemo(
    () => [
      { name: 'S', value: current?.S ?? 0, color: COLORS.S },
      { name: 'I', value: current?.I ?? 0, color: COLORS.I },
      { name: 'R', value: current?.R ?? 0, color: COLORS.R },
    ],
    [current],
  )

  return (
    <main className="app">
      <header className="hero glass">
        <h1>Модель эпидемии SIR</h1>
        <p>Системная динамика: запасы S/I/R и потоки заражения/выздоровления</p>
      </header>

      <section className="kpis">
        <article className="glass kpi"><h3>S</h3><p>{(current?.S ?? 0).toFixed(0)}</p></article>
        <article className="glass kpi"><h3>I</h3><p>{(current?.I ?? 0).toFixed(0)}</p></article>
        <article className="glass kpi"><h3>R</h3><p>{(current?.R ?? 0).toFixed(0)}</p></article>
        <article className="glass kpi"><h3>R0 = β/γ</h3><p>{reproduction.toFixed(2)}</p></article>
        <article className="glass kpi"><h3>Пик эпидемии</h3><p>{peak.I.toFixed(0)} (день {peak.day.toFixed(1)})</p></article>
      </section>

      <section className="layout">
        <article className="glass panel controls">
          <h2>Параметры модели</h2>
          <label>
            β — скорость заражения: <b>{beta.toFixed(2)}</b>
            <input type="range" min="0.1" max="1" step="0.01" value={beta} onChange={(e) => setBeta(Number(e.target.value))} />
          </label>
          <label>
            γ — скорость выздоровления: <b>{gamma.toFixed(2)}</b>
            <input type="range" min="0.05" max="0.5" step="0.01" value={gamma} onChange={(e) => setGamma(Number(e.target.value))} />
          </label>
          <label>
            Начально заражённых I0: <b>{initialInfected}</b>
            <input
              type="range"
              min="1"
              max="100"
              step="1"
              value={initialInfected}
              onChange={(e) => {
                const next = Number(e.target.value)
                setInitialInfected(next)
                resetSimulation(population, next)
              }}
            />
          </label>
          <label>
            Население N: <b>{population}</b>
            <input
              type="range"
              min="1000"
              max="10000"
              step="100"
              value={population}
              onChange={(e) => {
                const next = Number(e.target.value)
                setPopulation(next)
                resetSimulation(next, initialInfected)
              }}
            />
          </label>
          <label>
            Скорость симуляции: <b>{simSpeed.toFixed(1)}x</b>
            <input type="range" min="0.5" max="3" step="0.1" value={simSpeed} onChange={(e) => setSimSpeed(Number(e.target.value))} />
          </label>

          <div className="buttons">
            <button className="btn primary" type="button" onClick={() => setIsRunning(true)}>Запустить симуляцию</button>
            <button className="btn" type="button" onClick={() => setIsRunning((v) => !v)}>{isRunning ? 'Пауза' : 'Старт'}</button>
            <button className="btn" type="button" onClick={() => resetSimulation(population, initialInfected)}>Сброс</button>
          </div>

          <div className="scenarioGrid">
            {SCENARIOS.map((scenario) => (
              <button key={scenario.label} className="btn scenario" type="button" onClick={() => applyScenario(scenario)}>
                {scenario.label}
              </button>
            ))}
          </div>
        </article>

        <article className="glass panel chartPanel">
          <h2>Динамика S / I / R</h2>
          <div className="chartWrap">
            <ResponsiveContainer width="100%" height={350}>
              <LineChart data={history}>
                <CartesianGrid strokeDasharray="3 3" stroke="#4f6287" opacity={0.35} />
                <XAxis dataKey="day" tick={{ fill: '#d7e2ff' }} />
                <YAxis tick={{ fill: '#d7e2ff' }} />
                <Tooltip contentStyle={{ background: '#121c32cc', border: '1px solid #3f568a', borderRadius: 12 }} />
                <Legend />
                <ReferenceDot x={peak.day} y={peak.I} r={5} fill="#ffb4c3" stroke="none" label={{ value: 'Peak I', position: 'top', fill: '#ffe9ef' }} />
                <Line type="monotone" dataKey="S" stroke={COLORS.S} dot={false} strokeWidth={3} />
                <Line type="monotone" dataKey="I" stroke={COLORS.I} dot={false} strokeWidth={3} />
                <Line type="monotone" dataKey="R" stroke={COLORS.R} dot={false} strokeWidth={3} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <label className="timeline">
            Просмотр истории: день <b>{(current?.day ?? 0).toFixed(1)}</b>
            <input
              type="range"
              min="0"
              max={Math.max(0, history.length - 1)}
              step="1"
              value={Math.max(0, effectiveIndex)}
              onChange={(e) => setTimelineIndex(Number(e.target.value))}
              onDoubleClick={() => setTimelineIndex(null)}
            />
            <small>Двойной клик по слайдеру вернёт авто-режим (последняя точка)</small>
          </label>
        </article>
      </section>

      <section className="layout bottom">
        <article className="glass panel">
          <h2>Текущее распределение (Pie)</h2>
          <div className="pieWrap">
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={96} innerRadius={56}>
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ background: '#121c32cc', border: '1px solid #3f568a', borderRadius: 12 }} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <table className="sirTable">
            <thead><tr><th>Компонент</th><th>Текущее значение</th></tr></thead>
            <tbody>
              <tr><td>S (восприимчивые)</td><td>{(current?.S ?? 0).toFixed(2)}</td></tr>
              <tr><td>I (заражённые)</td><td>{(current?.I ?? 0).toFixed(2)}</td></tr>
              <tr><td>R (выздоровевшие)</td><td>{(current?.R ?? 0).toFixed(2)}</td></tr>
              <tr><td>N = S + I + R</td><td>{((current?.S ?? 0) + (current?.I ?? 0) + (current?.R ?? 0)).toFixed(2)}</td></tr>
            </tbody>
          </table>
        </article>

        <article className="glass panel theory">
          <h2>Теория и связь с системной динамикой</h2>
          <details open>
            <summary>Что такое SIR-модель</summary>
            <p>Это классическая модель распространения инфекции, где население разделено на три запаса: S, I и R.</p>
          </details>
          <details>
            <summary>Параметры β и γ</summary>
            <p>β определяет интенсивность заражения, γ — скорость выздоровления. Они задают форму эпидемической кривой.</p>
          </details>
          <details>
            <summary>Репродуктивное число R₀</summary>
            <p>R₀ = β/γ. Если R₀ &gt; 1, эпидемия растёт; если R₀ &lt; 1, затухает.</p>
          </details>
          <details>
            <summary>Системная динамика: запасы и потоки</summary>
            <p>S, I, R — это запасы; потоки: S→I (заражение) и I→R (выздоровление).</p>
          </details>
          <details>
            <summary>Где применяется</summary>
            <p>COVID-19, сезонный грипп, оценка мер вмешательства, планирование медицинских мощностей.</p>
          </details>

          <div className="flowScheme">
            <div className="node s">S</div>
            <div className="arrow">→</div>
            <div className="node i">I</div>
            <div className="arrow">→</div>
            <div className="node r">R</div>
          </div>
        </article>
      </section>
    </main>
  )
}

export default App
