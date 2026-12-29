import { useState, useEffect } from 'react'
import { useSelector } from 'react-redux'
import { useLocation } from 'react-router-dom'
import { api } from '../services/api'
import { OPTIMIZED, EDITION } from '../config'
import { loadAxe } from '@audit-engine'
const commits = []
export function onRender(id, phase, actualDuration, baseDuration, startTime, commitTime) {
  if (commits.length < 10000)
    commits.push({ id, phase, actualDuration, baseDuration, startTime, commitTime })
}
function downloadRun(run, name) {
  const url = URL.createObjectURL(
      new Blob([JSON.stringify(run, null, 2)], { type: 'application/json' })
    ),
    a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export default function Diagnostics() {
  const user = useSelector((s) => s.auth.user),
    location = useLocation()
  const [experiment, setExperiment] = useState(''),
    [conditions, setConditions] = useState(''),
    [collect, setCollect] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    setCollect(false)
  }, [user?.id])
  useEffect(() => {
    if (!collect || !user) return
    let active = true
    const page = location.pathname
    import('web-vitals').then(({ onLCP, onCLS, onINP, onFCP, onTTFB }) => {
      if (!active) return
      const send = (metric) => {
        if (active)
          api('/research/telemetry', {
            method: 'POST',
            body: { metric: metric.name, value: metric.value, page },
          }).catch(() => {})
      }
      // Web Vitals belong to a document navigation, not an arbitrary SPA route.
      for (const register of [onLCP, onCLS, onINP, onFCP, onTTFB]) register(send)
    })
    return () => {
      active = false
    }
  }, [collect, user?.id])
  function envelope(tool, metrics, details) {
    if (experiment.trim().length < 3 || conditions.trim().length < 10)
      throw new Error('Enter an experiment name and full test conditions first.')
    return {
      tool,
      stage: OPTIMIZED ? 'optimized' : 'baseline',
      experiment: experiment.trim(),
      conditions: conditions.trim(),
      page: location.pathname,
      measured_at: new Date().toISOString(),
      metrics,
      details,
    }
  }
  async function axe() {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const engine = await loadAxe()
      if (window.location.pathname !== location.pathname)
        throw new Error('The page changed. Run the scan again.')

      const result = await engine.run(
        { include: [document.documentElement], exclude: [['#research-tools']] },
        { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }
      )
      if (window.location.pathname !== location.pathname)
        throw new Error('The page changed. Run the scan again.')
      const run = envelope(
        'axe',
        { violations: result.violations.length, incomplete: result.incomplete.length },
        {
          axeVersion: result.testEngine.version,
          scope: 'Current document excluding Research tools; current rendered state only.',
          violations: result.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            help: v.help,
            helpUrl: v.helpUrl,
            nodes: v.nodes.map((n) => ({ target: n.target, failureSummary: n.failureSummary })),
          })),
          incomplete: result.incomplete.map((v) => ({
            id: v.id,
            help: v.help,
            nodes: v.nodes.map((n) => ({ target: n.target, failureSummary: n.failureSummary })),
          })),
        }
      )
      downloadRun(run, 'accesslearn-axe-run.json')
      setMessage(
        'Downloaded ' +
          result.violations.length +
          ' rule violations and ' +
          result.incomplete.length +
          ' rules needing manual review. Import the JSON as an administrator.'
      )
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  function profiler() {
    try {
      if (!commits.length)
        throw new Error(
          'No React profiling commits captured. Use npm run build:profile or npm run build:baseline-profile, then start that build. See the research guide.'
        )
      downloadRun(
        envelope(
          'profiler',
          {
            commit_count: commits.length,
            total_render_ms: commits.reduce((n, c) => n + c.actualDuration, 0),
          },
          {
            commits: [...commits],
            scope:
              'React Profiler render durations, not total CPU time or energy; 10000-commit buffer limit.',
          }
        ),
        'accesslearn-profiler-run.json'
      )
      setMessage('Profiling data exported. Use the same profiled build type for both stages.')
    } catch (e) {
      setError(e.message)
    }
  }
  if (EDITION < 7) return null
  return (
    <details className="diagnostics container" id="research-tools">
      <summary>
        Research tools <span className="muted">· optional measurement</span>
      </summary>
      <div className="stack">
        <p>
          These tools record the currently rendered page. They do not certify accessibility or measure
          battery energy. Build variant: <strong>{OPTIMIZED ? 'optimized' : 'baseline'}</strong>.
        </p>
        <label>
          Experiment name
          <input value={experiment} onChange={(e) => setExperiment(e.target.value)} maxLength="100" />
        </label>
        <label>
          Test conditions
          <textarea
            rows="2"
            value={conditions}
            onChange={(e) => setConditions(e.target.value)}
            maxLength="2000"
            placeholder="Device, browser, task, viewport, network, CPU, cache, role and dataset"
          />
        </label>
        <div className="button-row">
          <button className="secondary" onClick={axe} disabled={busy}>
            {busy ? 'Checking…' : 'Run axe and export JSON'}
          </button>
          <button
            className="secondary"
            onClick={() => {
              commits.length = 0
              setMessage('React profiling buffer cleared. Perform your test task, then export.')
            }}
          >
            Reset profiling buffer
          </button>
          <button className="secondary" onClick={profiler}>
            Export React profiling
          </button>
        </div>
        {user && (
          <label className="check-row">
            <input type="checkbox" checked={collect} onChange={(e) => setCollect(e.target.checked)} />
            Send this visit’s Web Vitals to the project database
          </label>
        )}
        <p className="muted">
          Timing collection is off by default. It links measurements to your account and the pathname
          where collection begins; no query strings or entered text are sent. It may not report until
          interaction or page hiding. Disable collection or sign out to stop new sends.
        </p>
        {error && (
          <p role="alert" className="notice error">
            {error}
          </p>
        )}
        <p role="status">{message}</p>
      </div>
    </details>
  )
}
