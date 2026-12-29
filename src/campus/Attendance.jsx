import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarPlus, ClipboardCheck, Printer, Save, UsersRound } from 'lucide-react'
import { statuses, totals, rateText } from '../../shared/attendance.mjs'
import { PageHeading, State } from '../components/Common'
import { useResource } from '../hooks/useResource'
import { root, CourseChoice, Export, localDate, useAction, Person } from './Common'

export const rule =
  'Present and late count as attended. Excused and unmarked entries are excluded from the percentage.'
export function AttendanceStats({ entries }) {
  const s = totals(entries)
  return (
    <div className="att-stats">
      {[
        ['Attendance', rateText(s.rate)],
        ...Object.entries(statuses).map(([key, label]) => [label, s[key]]),
      ].map(([label, value]) => (
        <div key={label}>
          <strong>{value}</strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  )
}
export function Attendance() {
  const dirty = useRef(false)
  const guard = () => !dirty.current || window.confirm('Leave without saving the attendance changes?')
  useEffect(() => {
    function warn(e) {
      if (!dirty.current) return
      e.preventDefault()
      e.returnValue = ''
    }
    function protect(e) {
      if (
        !dirty.current ||
        !e.target.closest('a[href]') ||
        e.ctrlKey ||
        e.metaKey ||
        e.target.closest('a')?.target === '_blank'
      )
        return
      if (!guard()) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', protect, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('click', protect, true)
    }
  }, [])
  return (
    <div className="attendance-page">
      <PageHeading
        eyebrow="Class management"
        title="Attendance"
        action={
          <Link className="button secondary" to="/admin/reports">
            Attendance reports
          </Link>
        }
      >
        Generate a class list, mark attendance and reopen a saved register to make corrections.
      </PageHeading>
      <CourseChoice guard={guard}>
        {(course) => <ClassList course={course} dirty={dirty} guard={guard} />}
      </CourseChoice>
    </div>
  )
}
function ClassList({ course, dirty, guard }) {
  const list = useResource(root + '/classes?course=' + course.id)
  const [current, setCurrent] = useState(''),
    act = useAction()
  function create(e) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    act.send(
      root + '/classes',
      'POST',
      { date: data.get('date'), title: data.get('title'), course: course.id },
      ({ id }) => {
        list.reload()
        setCurrent(id)
        return 'Register created. All students start unmarked.'
      }
    )
  }
  function choose(value) {
    if (guard()) {
      dirty.current = false
      act.clear()
      setCurrent(value)
    }
  }
  useEffect(() => {
    dirty.current = false
  }, [course.id])
  return (
    <>
      <div className="between no-print">
        <Link to={'/admin/roster?course=' + course.id}>
          <UsersRound size={16} /> Manage class list
        </Link>
        <Link to={'/admin/reports?course=' + course.id}>Course reports →</Link>
      </div>
      <div className="panel no-print">
        <div className="form-row">
          <label>
            Register
            <select value={current} onChange={(e) => choose(e.target.value)}>
              <option value="">New class</option>
              {list.data?.classes.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.day} · {c.title} · {c.size - c.missing}/{c.size} marked
                </option>
              ))}
            </select>
          </label>
          {current && (
            <button className="secondary" onClick={() => choose('')}>
              <CalendarPlus size={16} />
              New class
            </button>
          )}
        </div>
        <State {...list} retry={list.reload} />
        {!current && (
          <form onSubmit={create} className="stack register-form">
            <div className="form-row">
              <label>
                Class date
                <input type="date" required name="date" defaultValue={localDate()} />
              </label>
              <label>
                Class name
                <input
                  name="title"
                  placeholder="e.g. Morning lab"
                  required
                  maxLength={100}
                  defaultValue="Class 1"
                />
              </label>
            </div>
            <p className="muted">
              The list includes active students currently enrolled on this course. Give each class on the
              same day a different name.
            </p>
            <button disabled={act.busy}>
              <CalendarPlus size={17} />
              Generate register
            </button>
          </form>
        )}
        {act.feedback}
      </div>
      {current && (
        <Register
          key={current}
          id={current}
          dirty={dirty}
          refresh={list.reload}
          removed={() => {
            setCurrent('')
            list.reload()
            act.clear()
          }}
        />
      )}
      {!current && !!list.data?.classes.length && (
        <section className="panel rows">
          <h2>Saved registers</h2>
          {list.data.classes.map((s) => (
            <div className="student-line between" key={s.id}>
              <div>
                <strong>{s.title}</strong>
                <small className="block">
                  {s.day} · {s.size - s.missing} of {s.size} marked
                </small>
              </div>
              <button className="secondary small" onClick={() => choose(s.id)}>
                Open register
                <span className="sr-only">
                  {' '}
                  {s.title} {s.day}
                </span>
              </button>
            </div>
          ))}
        </section>
      )}
    </>
  )
}
function Register({ id, dirty, refresh, removed }) {
  const state = useResource(root + '/classes/' + id),
    act = useAction()
  const [draft, setDraft] = useState(null)
  const ref = useRef(null)
  useEffect(() => {
    if (state.data) {
      setDraft(null)
      ref.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [state.data])
  if (!state.data) return <State {...state} retry={state.reload} />
  const { session, entries } = draft || state.data
  const changed = Boolean(draft)
  function change(updates) {
    dirty.current = true
    act.clear()
    setDraft({ session, entries, ...updates })
  }
  function setEntry(idx, values) {
    change({ entries: entries.map((entry, i) => (i === idx ? { ...entry, ...values } : entry)) })
  }
  function submit(action) {
    if (
      action === 'void' &&
      !confirm('Void this register? It will be removed from attendance totals and student histories.')
    )
      return
    const payload = action
      ? { action }
      : {
          title: session.title,
          date: session.day,
          entries: entries.map(({ student_id, status, note }) => ({ student_id, status, note })),
        }
    act.send(root + '/classes/' + id, 'PUT', { revision: session.revision, ...payload }, (r) => {
      dirty.current = false
      setDraft(null)
      if (action === 'void') {
        removed()
        return
      }
      state.reload()
      refresh()
      return action === 'refresh'
        ? r.changed + ' new student(s) added. Existing marks kept.'
        : 'Attendance saved.'
    })
  }
  const summary = totals(entries)
  return (
    <section ref={ref} className="panel register-sheet">
      <div className="between">
        <div>
          <p className="eyebrow">{session.course}</p>
          <h2>
            {session.title} · {session.day}
          </h2>
        </div>
        <span role="status" className={'state-chip ' + (changed ? 'late' : 'present')}>
          {changed ? 'Unsaved changes' : 'Saved register'}
        </span>
      </div>
      <AttendanceStats entries={entries} />
      <small>{rule}</small>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <fieldset disabled={act.busy} className="plain-field">
          <legend className="sr-only">Edit register</legend>
          <div className="form-row no-print">
            <label>
              Class date
              <input
                type="date"
                required
                value={session.day}
                onChange={(e) => change({ session: { ...session, day: e.target.value } })}
              />
            </label>
            <label>
              Class name
              <input
                required
                maxLength={100}
                value={session.title}
                onChange={(e) => change({ session: { ...session, title: e.target.value } })}
              />
            </label>
          </div>
          <div className="row-actions no-print">
            <button
              type="button"
              className="secondary small"
              disabled={!summary.unmarked}
              onClick={() =>
                change({
                  entries: entries.map((e) =>
                    e.status === 'unmarked' ? { ...e, status: 'present' } : e
                  ),
                })
              }
            >
              <ClipboardCheck size={16} />
              Mark remaining present
            </button>
            <button
              type="button"
              className="secondary small"
              disabled={changed}
              onClick={() => submit('refresh')}
            >
              Add new enrolments
            </button>
          </div>
          {entries.map((person, i) => (
            <div className="register-entry" key={person.student_id}>
              <Person person={person} />
              <div
                className="status-set no-print"
                role="group"
                aria-label={'Attendance for ' + person.name}
              >
                {Object.entries(statuses).map(([key, label]) => (
                  <button
                    className={'mark ' + key}
                    key={key}
                    aria-pressed={person.status === key}
                    type="button"
                    onClick={() => setEntry(i, { status: key })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="print-only">
                {statuses[person.status]} · {person.note}
              </div>
              <input
                className="no-print"
                aria-label={'Note for ' + person.name}
                placeholder="Optional note visible to student"
                maxLength={240}
                value={person.note}
                onChange={(e) => setEntry(i, { note: e.target.value })}
              />
            </div>
          ))}
          <div className="button-row no-print">
            <button disabled={!changed}>
              <Save size={16} />
              Save attendance
            </button>
            {changed && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  dirty.current = false
                  setDraft(null)
                  act.clear()
                  state.reload()
                }}
              >
                Discard edits
              </button>
            )}
            {!changed && (
              <>
                <Export
                  name={'register-' + session.day}
                  labels={['Date', 'Class', 'Course', 'Student', 'Email', 'Mark', 'Note']}
                  rows={entries.map((e) => [
                    session.day,
                    session.title,
                    session.course,
                    e.name,
                    e.email,
                    statuses[e.status],
                    e.note,
                  ])}
                >
                  Register CSV
                </Export>
                <button type="button" className="secondary small" onClick={() => window.print()}>
                  <Printer size={16} />
                  Print
                </button>
              </>
            )}
          </div>
        </fieldset>
      </form>
      {act.feedback}
      <details className="no-print">
        <summary>Register options</summary>
        <p>Voiding a register excludes it from reports. The audit history keeps the action.</p>
        <button disabled={act.busy || changed} className="danger small" onClick={() => submit('void')}>
          Void register
        </button>
      </details>
    </section>
  )
}
export function MyAttendance() {
  const state = useResource('/attendance')
  return (
    <>
      <PageHeading eyebrow="My learning" title="My attendance">
        Only marked classes appear here. {rule}
      </PageHeading>
      <State {...state} retry={state.reload} />
      {state.data && (
        <section className="panel rows">
          <AttendanceStats entries={state.data.attendance} />
          {state.data.attendance.length ? (
            state.data.attendance.map((e) => (
              <article key={e.id} className="student-line">
                <div className="between">
                  <div>
                    <strong>{e.course}</strong>
                    <small className="block">
                      {e.day} · {e.title}
                    </small>
                  </div>
                  <span className={'state-chip ' + e.status}>{statuses[e.status]}</span>
                </div>
                {e.note && <p>{e.note}</p>}
              </article>
            ))
          ) : (
            <p>You have no marked classes yet.</p>
          )}
        </section>
      )}
    </>
  )
}
