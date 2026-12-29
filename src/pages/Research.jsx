import {useAiraValue} from '../components/aira-controls'
import { useState } from 'react'
import { useResource } from '../hooks/useResource'
import { api, downloadResearch } from '../services/api'
import { PageHeading, State, Feedback, formatDate } from '../components/Common'
import { metricInfo } from '../../shared/research.mjs'
const criteria = [
  'Keyboard: complete the main task without a mouse',
  'Focus: visible and not obscured',
  'Route changes: meaningful focus destination',
  'Reflow: no lost content at 320 CSS px',
  'Text resize: content usable at 200%',
  'Screen reader: headings, landmarks and control names',
  'Forms: errors identified and announced',
  'Dynamic status messages: announced appropriately',
  'Media: captions and transcripts verified',
  'Touch: targets and alternatives to dragging verified',
]
const initial = () => ({
  tool: 'lighthouse',
  stage: 'baseline',
  experiment: '',
  page: '/',
  conditions: '',
  measured_at: new Date().toISOString(),
  metrics: {},
  details: {},
})
export default function Research({ accessibility = false }) {
  const [form, setForm] = useState(initial),
    [checks, setChecks] = useState(
      criteria.map((criterion) => ({ criterion, status: 'untested', notes: '' }))
    ),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [fileName, setFileName] = useState('')
  const [filter, setFilter] = useState(''),
    state = useResource('/research/runs' + (filter ? '?experiment=' + encodeURIComponent(filter) : '')),
    telemetry = useResource(accessibility ? null : '/research/telemetry')
  useAiraValue('research.filter',filter,setFilter,'Research experiment filter')
  const runs = (state.data?.runs || []).filter((r) =>
    accessibility ? ['axe', 'manual'].includes(r.tool) : !['axe', 'manual'].includes(r.tool)
  )
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  async function loadFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    setMessage('')
    try {
      if (file.size > 1800000)
        throw new Error('Choose a JSON report under 1.8 MB. Keep larger raw reports separately.')
      const value = JSON.parse(await file.text())
      if (value.lighthouseVersion) {
        setForm((f) => ({
          ...f,
          tool: 'lighthouse',
          report: value,
          metrics: {},
          details: {},
          page: new URL(value.finalDisplayedUrl || value.finalUrl || value.requestedUrl).pathname,
          measured_at: value.fetchTime,
        }))
      } else {
        if (!value.tool || !value.metrics)
          throw new Error('Use a Lighthouse report or the documented AccessLearn run format.')
        setForm(value)
        if (value.tool === 'manual' && value.details?.checks) setChecks(value.details.checks)
      }
      setFileName(file.name)
    } catch (e) {
      setError(e.message)
      setFileName('')
    }
  }
  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const payload =
        form.tool === 'manual'
          ? { ...form, report: undefined, measured_at: new Date().toISOString(), details: { checks } }
          : form
      await api('/research/runs', { method: 'POST', body: payload })
      setMessage('Measurement recorded. Keep the original report with your project evidence.')
      state.reload()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function download(format) {
    try {
      await downloadResearch(format, filter)
    } catch (e) {
      setError(e.message)
    }
  }
  return (
    <>
      <PageHeading
        eyebrow="Measured evidence"
        title={accessibility ? 'Accessibility audits' : 'Performance research'}
      >
        {accessibility
          ? 'Combine automated checks with manual evaluation. A score does not establish WCAG conformance.'
          : 'Import measured runs. No measurements are pre-filled; resource-use proxies are not battery measurements.'}
      </PageHeading>
      <div className="panel">
        <div className="section-heading">
          <h2>Recorded runs</h2>
          <div className="button-row">
            <button className="secondary small" onClick={() => download('json')}>
              Export JSON
            </button>
            <button className="secondary small" onClick={() => download('csv')}>
              Export CSV
            </button>
          </div>
        </div>
        <label>
          Filter by exact experiment name
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Leave blank for all experiments"
          />
        </label>
        <State {...state} retry={state.reload} />
        {runs.length ? (
          <div className="table-wrap" role="region" tabIndex="0" aria-label="Recorded research runs">
            <table>
              <thead>
                <tr>
                  <th>Experiment</th>
                  <th>Source</th>
                  <th>Stage / page</th>
                  <th>Measured</th>
                  <th>Metrics</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">{r.experiment}</th>
                    <td>{r.tool}</td>
                    <td>
                      {r.stage}
                      <br />
                      {r.page}
                    </td>
                    <td>{formatDate(r.measured_at)}</td>
                    <td>
                      {Object.entries(r.metrics).map(([k, v]) => (
                        <div key={k}>
                          {metricInfo[k]?.[0] || k}:{' '}
                          {Number(v).toLocaleString(undefined, { maximumFractionDigits: 3 })}{' '}
                          {metricInfo[k]?.[1]}
                        </div>
                      ))}
                      <details>
                        <summary>Conditions and findings</summary>
                        <p>{r.conditions}</p>
                        <pre>{JSON.stringify(r.details, null, 2)}</pre>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          !state.loading && (
            <p className="empty">
              No {accessibility ? 'accessibility' : 'performance'} measurements recorded for this filter.
            </p>
          )
        )}
        <p className="muted">
          Up to 1000 recent runs. Exports include all tools for the selected experiment.
        </p>
      </div>
      <form onSubmit={save} className="panel stack">
        <h2>Add an actual measurement</h2>
        <label>
          Import a JSON file
          <input type="file" accept=".json,application/json" onChange={loadFile} />
        </label>
        {fileName && <p>Loaded: {fileName}</p>}
        <div className="button-row">
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setForm({ ...initial(), tool: 'manual' })
              setFileName('')
            }}
          >
            Start manual checklist
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setForm(initial())
              setFileName('')
            }}
          >
            Clear import
          </button>
        </div>
        <p className="muted">
          Lighthouse: export JSON from Chrome. Axe and React profiling: use Research tools below the page
          you test. WebPageTest and battery data: use the documented JSON format in research/README.md.
        </p>
        <div className="settings-grid">
          <label>
            Source
            <input value={form.tool} readOnly />
          </label>
          <label>
            Stage
            <select value={form.stage} onChange={(e) => set('stage', e.target.value)}>
              <option value="baseline">Baseline</option>
              <option value="optimized">Optimized</option>
            </select>
          </label>
          <label>
            Experiment name
            <input
              value={form.experiment}
              onChange={(e) => set('experiment', e.target.value)}
              minLength="3"
              maxLength="100"
              required
              placeholder="e.g. course-flow-mobile"
            />
          </label>
          <label>
            Page pathname
            <input
              value={form.page}
              onChange={(e) => set('page', e.target.value)}
              required
              maxLength="200"
              placeholder="/courses"
            />
          </label>
        </div>
        <label>
          Exact test conditions
          <textarea
            value={form.conditions}
            onChange={(e) => set('conditions', e.target.value)}
            required
            minLength="10"
            maxLength="2000"
            rows="3"
            placeholder="Device; browser/tool versions; network; CPU throttle; viewport; account role; task; cache; dataset. Use exactly the same text for comparable runs."
          />
        </label>
        {form.tool === 'manual' && (
          <div>
            {checks.map((check, i) => (
              <fieldset key={i} className="manual-check">
                <legend>{check.criterion}</legend>
                <label>
                  Status
                  <select
                    value={check.status}
                    onChange={(e) =>
                      setChecks((c) => c.map((x, j) => (i === j ? { ...x, status: e.target.value } : x)))
                    }
                  >
                    <option value="untested">Not tested</option>
                    <option value="pass">Pass</option>
                    <option value="fail">Fail</option>
                  </select>
                </label>
                <label>
                  Evidence / observed issue
                  <textarea
                    value={check.notes}
                    onChange={(e) =>
                      setChecks((c) => c.map((x, j) => (i === j ? { ...x, notes: e.target.value } : x)))
                    }
                    maxLength="2000"
                    rows="2"
                  />
                </label>
              </fieldset>
            ))}
            <p className="notice">
              This is a starter task checklist, not an exhaustive WCAG conformance evaluation. Keep
              criterion-level evidence separately.
            </p>
          </div>
        )}
        {form.tool !== 'manual' && !form.report && (
          <p className="muted">
            Imported metrics:{' '}
            {Object.keys(form.metrics).length ? JSON.stringify(form.metrics) : 'none yet'}
          </p>
        )}
        <Feedback error={error} message={message} />
        <button
          disabled={
            busy || (form.tool !== 'manual' && !form.report && !Object.keys(form.metrics).length)
          }
        >
          {busy ? 'Recording…' : 'Record measurement'}
        </button>
      </form>
      {!accessibility && (
        <section className="panel">
          <h2>Opt-in field timings · last 30 days</h2>
          <p>
            Samples are sent only when a signed-in visitor enables collection in Research tools. Missing
            metrics are not zero. These observations are separate from controlled baseline/optimized
            experiments.
          </p>
          <State {...telemetry} retry={telemetry.reload} />
          {telemetry.data?.samples.length ? (
            <div className="table-wrap" role="region" tabIndex="0" aria-label="Field timings">
              <table>
                <thead>
                  <tr>
                    <th>Page</th>
                    <th>Metric</th>
                    <th>Samples</th>
                    <th>Median</th>
                    <th>75th percentile</th>
                  </tr>
                </thead>
                <tbody>
                  {telemetry.data.samples.map((s, i) => (
                    <tr key={i}>
                      <th scope="row">{s.page}</th>
                      <td>
                        {s.metric}
                        {s.metric === 'CLS' ? '' : ' (ms)'}
                      </td>
                      <td>{s.samples}</td>
                      <td>{Number(s.median).toFixed(3)}</td>
                      <td>{Number(s.p75).toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>No field timing samples.</p>
          )}
        </section>
      )}
    </>
  )
}
export function Comparison() {
  const [experiment, setExperiment] = useState(''),
    state = useResource(
      '/research/comparison' + (experiment ? '?experiment=' + encodeURIComponent(experiment) : '')
    )
  useAiraValue('research.comparison',experiment,setExperiment,'Comparison experiment filter')
  const fmt = (v) =>
    v === null ? '—' : Number(v).toLocaleString(undefined, { maximumFractionDigits: 3 })
  return (
    <>
      <PageHeading eyebrow="Final Version / controlled evaluation" title="Baseline vs optimized">
        Groups match only when experiment, tool, page and test conditions are identical. A positive
        improvement percentage follows the metric’s direction; it does not prove causation.
      </PageHeading>
      <label>
        Exact experiment name
        <input
          value={experiment}
          onChange={(e) => setExperiment(e.target.value)}
          placeholder="All experiments"
        />
      </label>
      <State {...state} retry={state.reload} />
      {state.data?.groups.map((g, i) => (
        <section className="panel" key={i}>
          <p className="eyebrow">{g.tool + ' / ' + g.page}</p>
          <h2>{g.experiment}</h2>
          <p>{g.conditions}</p>
          <p>
            {g.baseline} baseline runs · {g.optimized} optimized runs
          </p>
          {(g.baseline < 5 || g.optimized < 5) && (
            <p className="notice">
              Collect at least five comparable runs per stage before interpreting this comparison. More
              runs may be needed for noisy metrics.
            </p>
          )}
          <div
            className="table-wrap"
            role="region"
            tabIndex="0"
            aria-label={g.experiment + ' comparison'}
          >
            <table>
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Baseline median</th>
                  <th>Optimized median</th>
                  <th>Change (O − B)</th>
                  <th>Improvement</th>
                </tr>
              </thead>
              <tbody>
                {g.metrics.map((m) => (
                  <tr key={m.key}>
                    <th scope="row">
                      {m.label}
                      <span className="muted"> {m.unit}</span>
                    </th>
                    <td>
                      {fmt(m.baseline)}
                      <small>
                        n={m.nBaseline} · range {fmt(m.baselineMin)}–{fmt(m.baselineMax)}
                      </small>
                    </td>
                    <td>
                      {fmt(m.optimized)}
                      <small>
                        n={m.nOptimized} · range {fmt(m.optimizedMin)}–{fmt(m.optimizedMax)}
                      </small>
                    </td>
                    <td>{fmt(m.delta)}</td>
                    <td>
                      {m.improvementPercent === null
                        ? 'Not comparable'
                        : fmt(m.improvementPercent) + '%'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      {state.data && !state.data.groups.length && (
        <p className="panel empty">
          No research runs yet. Record baseline and optimized measurements in the research workspace.
        </p>
      )}
      <p className="notice">
        No p-values or statistical significance claims are generated. Report raw runs, methods,
        limitations and adverse results. A zero baseline has no defined relative percentage improvement.
      </p>
    </>
  )
}
