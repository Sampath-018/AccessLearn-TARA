import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Accessibility, Activity, PackageOpen, Download, FileArchive, Timer } from 'lucide-react'
import { useResource } from '../hooks/useResource'
import { api, downloadResearch } from '../services/api'
import { PageHeading, State, Feedback } from '../components/Common'

const number = (value) =>
  value == null ? '—' : value.toLocaleString(undefined, { maximumFractionDigits: 2 })
export default function Bundles() {
  const bundles = useResource('/research/bundles')
  const [experiment, setExperiment] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('')
  const data = bundles.data
  const options = {
    performance: [
      Timer,
      'Performance',
      data?.runCount + ' Lighthouse runs, metrics CSV and build identifiers.',
    ],
    accessibility: [
      Accessibility,
      'Accessibility',
      data?.scans + ' axe reports, keyboard workflow results and reflow checks.',
    ],
    profiler: [
      Activity,
      'React Profiler',
      data?.profiles + ' navigation recordings with commit durations.',
    ],
    complete: [
      PackageOpen,
      'Complete research set',
      'All three sets, validation notes and a manual review worksheet.',
    ],
  }
  async function action(importing) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (importing) {
        const result = await api('/research/reference', { method: 'POST', body: {} })
        setMessage(
          'Added ' +
            result.inserted +
            ' reference runs. Skipped ' +
            result.skipped +
            ' already recorded.'
        )
      } else {
        await downloadResearch('zip', experiment.trim())
        setMessage('Your ZIP download has started.')
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <PageHeading eyebrow="Research workspace" title="Research bundles">
        Download evidence from the supplied course catalogue or export your own recorded experiments.
      </PageHeading>
      <nav className="research-nav" aria-label="Research shortcuts">
        <Link to="/admin/accessibility">Record an audit</Link>
        <Link to="/admin/performance">Add a measurement</Link>
        <Link to="/admin/comparison">Compare runs →</Link>
      </nav>
      <State {...bundles} retry={bundles.reload} />
      {data && (
        <>
          <h2>Reference downloads</h2>
          <div className="bundle-grid">
            {data.bundles.map((b) => {
              const [Icon, title, copy] = options[b.id]
              return (
                <article className={'panel bundle bundle-' + b.id} key={b.id}>
                  <div className="bundle-title">
                    <Icon size={23} />
                    <h3>{title}</h3>
                  </div>
                  <p>{copy}</p>
                  <a
                    href={'/api/research/bundles/' + b.id}
                    download={b.file}
                    className="button secondary"
                  >
                    <Download size={16} />
                    Download ZIP <span className="sr-only">for {title}</span>
                  </a>
                  <small>
                    {b.files} files · {number(b.bytes / 1024)} KiB
                  </small>
                </article>
              )
            })}
          </div>
          {!data.bundles.length && (
            <p className="notice">
              Reference reports are missing. Restore the research folder from the release ZIP.
            </p>
          )}
          {!!data.metrics.length && (
            <section className="panel">
              <h2>Course catalogue benchmark</h2>
              <p className="muted">
                Median of repeated mobile simulations for /courses. Actual results depend on the device
                and network. Scores alone cannot establish accessibility conformance.
              </p>
              <div className="table-scroll" tabIndex="0" role="region" aria-label="Reference medians">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Metric</th>
                      <th scope="col">Baseline</th>
                      <th scope="col">Optimized</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.metrics.map((m) => (
                      <tr key={m.key}>
                        <th scope="row">
                          {m.label} {m.unit && '(' + m.unit + ')'}
                        </th>
                        <td>{number(m.baseline)}</td>
                        <td>{number(m.optimized)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>
                Import these reports under “AccessLearn Campus reference” to explore the ranges in
                Compare runs. Previously recorded measurements are skipped.
              </p>
              <button disabled={busy} onClick={() => action(true)}>
                Import {data.runCount} reference runs
              </button>
            </section>
          )}
        </>
      )}
      <Feedback message={message} error={error} />
      <section className="panel">
        <h2>Export recorded experiments</h2>
        <p>
          Get up to 1,000 recent measurements, a CSV and grouped comparisons. Leave the experiment name
          empty for all experiments. Check notes for personal information before sharing.
        </p>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            action(false)
          }}
        >
          <label>
            Exact experiment name (optional)
            <input value={experiment} onChange={(e) => setExperiment(e.target.value)} maxLength={100} />
          </label>
          <button disabled={busy}>
            <FileArchive size={18} />
            Export recorded runs as ZIP
          </button>
        </form>
      </section>
    </>
  )
}
