import { Link } from 'react-router-dom'
export function PageHeading({ eyebrow, title, children, action }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 tabIndex="-1" id="page-title">
          {title}
        </h1>
        {children && <p className="lead">{children}</p>}
      </div>
      {action}
    </div>
  )
}
export function State({ loading, error, retry }) {
  if (loading)
    return (
      <p className="notice" role="status">
        Loading…
      </p>
    )
  if (error)
    return (
      <div className="notice error" role="alert">
        <p>{error}</p>
        {retry && <button onClick={retry}>Try again</button>}
        <p>
          <Link to="/login">Sign in</Link> if your session has expired.
        </p>
      </div>
    )
  return null
}
export function Milestone({ title }) {
  return (
    <>
      <PageHeading eyebrow="Implementation task" title={title} />
      <div className="panel">
        <h2>To be done</h2>
        <p>This feature is a pending implementation task in this project stage.</p>
        <Link to="/">Return home</Link>
      </div>
    </>
  )
}
export function Stat({ value, label }) {
  return (
    <div className="stat">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  )
}
export function Progress({ value, label }) {
  const n = Math.max(0, Math.min(100, Number(value) || 0))
  return (
    <div className="progress-wrap">
      <div>
        <span>{label}</span>
        <strong>{Math.round(n)}%</strong>
      </div>
      <progress value={n} max="100" aria-label={label}>
        {Math.round(n)}%
      </progress>
    </div>
  )
}
export function Feedback({ error, message }) {
  return (
    <>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <p className={message ? 'notice success' : 'sr-only'} role="status">
        {message || ''}
      </p>
    </>
  )
}
export const formatDate = (v) => (v ? new Date(v).toLocaleString() : '—')
export const percentage = (c) =>
  c.lessons_count ? Math.round((c.completed_count / c.lessons_count) * 100) : 0
export function Arrow() {
  return (
    <svg
      aria-hidden="true"
      className="arrow"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 12h16m-7-7 7 7-7 7" />
    </svg>
  )
}
