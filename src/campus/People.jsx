import {useAiraValue} from '../components/aira-controls'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { UserPlus, UsersRound, ShieldCheck, Pencil, ArrowUpRight, UserCheck } from 'lucide-react'
import { PageHeading, State } from '../components/Common'
import { useResource } from '../hooks/useResource'
import { root, CourseChoice, useAction, SearchBox, match, Person, Export } from './Common'
function AccountForm({ student, done, close }) {
  const state = useResource(student ? null : '/admin/courses')
  const act = useAction()
  function save(e) {
    e.preventDefault()
    const data = new FormData(e.currentTarget),
      body = { name: data.get('name'), email: data.get('email') }
    if (!student) Object.assign(body, { password: data.get('password'), courses: data.getAll('course') })
    act.send(
      root + '/students' + (student ? '/' + student.id : ''),
      student ? 'PUT' : 'POST',
      body,
      () =>
        done(
          student
            ? 'Student details saved.'
            : 'Student added. ' + body.courses.length + ' course(s) assigned.'
        )
    )
  }
  return (
    <form onSubmit={save} className="panel stack account-form">
      <h2>{student ? 'Edit student' : 'Create a student account'}</h2>
      <div className="form-row">
        <label>
          Full name
          <input required minLength={2} maxLength={100} name="name" defaultValue={student?.name} />
        </label>
        <label>
          Email address
          <input
            type="email"
            required
            name="email"
            maxLength={254}
            defaultValue={student?.email}
            autoComplete="off"
          />
        </label>
      </div>
      {student ? (
        <p className="muted">Changing the email signs this student out of all sessions.</p>
      ) : (
        <>
          <label>
            Initial password
            <input
              type="password"
              required
              minLength={12}
              maxLength={128}
              name="password"
              autoComplete="new-password"
            />
          </label>
          <small>
            Use at least 12 characters. Give the login to the student privately. They can change their
            password in Profile.
          </small>
          <State {...state} retry={state.reload} />
          {state.data && (
            <fieldset className="choice-box">
              <legend>Assign courses now (optional)</legend>
              {state.data.courses.map((c) => (
                <label className="check-row" key={c.id}>
                  <input type="checkbox" name="course" value={c.id} />
                  {c.title}
                  {!c.published && ' • Draft'}
                </label>
              ))}
              {!state.data.courses.length && <small>Add a course later from Courses.</small>}
            </fieldset>
          )}
        </>
      )}
      {act.feedback}
      <div className="button-row">
        <button disabled={act.busy}>{student ? 'Save student' : 'Create student'}</button>
        <button type="button" disabled={act.busy} className="secondary" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  )
}
export function Students() {
  const state = useResource('/admin/students'),
    [params] = useSearchParams()
  const [query, setQuery] = useState(''),
    [mode, setMode] = useState(''),
    [editing, setEditing] = useState(params.has('new') ? 'new' : null),
    [notice, setNotice] = useState('')
  useAiraValue('admin.students.query',query,setQuery,'Student search',{kind:'text'})
  useAiraValue('admin.students.mode',mode,setMode,'Account status',{kind:'select',options:[{label:'All accounts',value:''},{label:'Active',value:'active'},{label:'Suspended',value:'suspended'}]})
  const act = useAction()
  const filtered = (state.data?.students || []).filter(
    (s) => match(s, query) && (!mode || s.active === (mode === 'active'))
  )
  function begin(s) {
    setEditing(s)
    setNotice('')
    act.clear()
    document.getElementById('main-content').scrollIntoView({ block: 'start' })
  }
  function toggle(s) {
    if (
      s.active &&
      !confirm('Suspend ' + s.name + ' and sign them out? Their learning records will be retained.')
    )
      return
    setNotice('')
    act.send('/admin/students/' + s.id, 'PATCH', { active: !s.active }, () => {
      state.reload()
      return s.active ? 'Student suspended.' : 'Student reactivated.'
    })
  }
  return (
    <>
      <PageHeading
        eyebrow="People"
        title="Students"
        action={
          <button onClick={() => begin('new')} disabled={!!editing}>
            <UserPlus size={18} />
            Add student
          </button>
        }
      >
        Create accounts, assign courses and review each learner’s records.
      </PageHeading>
      {editing && (
        <AccountForm
          key={editing.id || 'new'}
          student={editing === 'new' ? null : editing}
          close={() => setEditing(null)}
          done={(msg) => {
            setNotice(msg)
            setEditing(null)
            setMode('')
            setQuery('')
            state.reload()
          }}
        />
      )}
      {notice && (
        <p role="status" className="notice success">
          {notice}
        </p>
      )}
      <div className="course-filters">
        <SearchBox value={query} change={setQuery} />
        <select aria-label="Account status" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="">All accounts</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>
      {act.feedback}
      <State {...state} retry={state.reload} />
      {state.data && (
        <>
          <div className="between">
            <span role="status">
              {filtered.length} of {state.data.students.length} students
            </span>
            <Export
              name="students"
              labels={['Student', 'Email', 'Status', 'Courses', 'Lessons completed', 'Test attempts']}
              rows={filtered.map((s) => [
                s.name,
                s.email,
                s.active ? 'Active' : 'Suspended',
                s.enrollments,
                s.completed,
                s.attempts,
              ])}
            >
              Export students
            </Export>
          </div>
          <div className="panel rows">
            {filtered.map((s) => (
              <article key={s.id} className="student-line">
                <div className="between">
                  <Person person={s} />
                  <span className={'state-chip ' + (s.active ? 'present' : 'absent')}>
                    {s.active ? 'Active' : 'Suspended'}
                  </span>
                </div>
                <p className="muted">
                  {s.enrollments} courses · {s.completed} lessons completed · {s.attempts} test attempts
                </p>
                <div className="row-actions">
                  <Link to={'/admin/roster?student=' + s.id}>Assign courses</Link>
                  <Link to={'/admin/reports?student=' + s.id}>View records</Link>
                  <button className="text-button" disabled={!!editing} onClick={() => begin(s)}>
                    <Pencil size={14} />
                    Edit<span className="sr-only"> {s.name}</span>
                  </button>
                  <button className="text-button" disabled={act.busy} onClick={() => toggle(s)}>
                    {s.active ? 'Suspend' : 'Reactivate'}
                    <span className="sr-only"> {s.name}</span>
                  </button>
                </div>
              </article>
            ))}
            {!filtered.length && (
              <p>
                {state.data.students.length
                  ? 'No accounts match these filters.'
                  : 'Create your first student with Add student.'}
              </p>
            )}
          </div>
        </>
      )}
    </>
  )
}
function Roster({ course }) {
  const state = useResource(root + '/roster/' + course.id),
    act = useAction()
  const [params] = useSearchParams(),
    student = params.get('student')
  const [selected, setSelected] = useState([]),
    [query, setQuery] = useState(''),
    [view, setView] = useState(student ? 'all' : 'enrolled')
  useAiraValue('roster.query',query,setQuery,'Roster search',{kind:'text'})
  useAiraValue('roster.view',view,value=>{setView(value);setSelected([])},'Enrolment status',{kind:'select',options:[{label:'Enrolled',value:'enrolled'},{label:'Not enrolled',value:'available'},{label:'Everyone',value:'all'}]})
  if (!state.data) return <State {...state} retry={state.reload} />
  const { students, course: current } = state.data
  const assigned = students.filter((x) => x.enrolled)
  const shown = students.filter(
    (s) =>
      (!student || student === s.id) &&
      match(s, query) &&
      (view === 'all' || s.enrolled === (view === 'enrolled'))
  )
  function update(data) {
    if (
      data.enroll === false &&
      !confirm(
        'Remove access for ' +
          data.students.length +
          ' student(s)? Saved progress and attendance stay on file.' +
          (current.assigned_only ? '' : ' This course allows self-enrolment.')
      )
    )
      return
    act.send(root + '/roster/' + course.id, 'PUT', data, (result) => {
      setSelected([])
      if (data.enroll && !student) {
        setView('enrolled')
        setQuery('')
      }
      state.reload()
      return data.students
        ? result.changes + ' enrolment(s) ' + (data.enroll ? 'added.' : 'removed.')
        : 'Course access updated.'
    })
  }
  const available = shown.filter((s) => s.active && !s.enrolled).map((s) => s.id)
  return (
    <>
      <section className="panel access-mode">
        <ShieldCheck />
        <div>
          <h2>Course access</h2>
          <p>
            {current.assigned_only
              ? 'Only students assigned by an administrator can open the lessons.'
              : 'Students can enrol themselves when the course is published.'}{' '}
            {!current.published && 'This draft stays hidden until you publish it.'}
          </p>
          <button
            className="secondary small"
            disabled={act.busy}
            onClick={() => update({ assigned_only: !current.assigned_only })}
          >
            {current.assigned_only ? 'Allow self-enrolment' : 'Restrict to assigned students'}
          </button>
        </div>
      </section>
      <div className="between">
        <h2>{assigned.length} enrolled</h2>
        <div className="row-actions">
          <Link to={'/admin/courses/' + course.id}>Course editor</Link>
          <Link to={'/admin/attendance?course=' + course.id}>
            Take attendance <ArrowUpRight size={16} />
          </Link>
        </div>
      </div>
      {student ? (
        <p className="notice">
          Showing the selected student.{' '}
          <Link to={'/admin/roster?course=' + course.id}>View whole class</Link>
        </p>
      ) : (
        <div className="course-filters">
          <SearchBox
            value={query}
            change={(q) => {
              setQuery(q)
              setSelected([])
            }}
          />
          <select
            aria-label="Enrolment status"
            value={view}
            onChange={(e) => {
              setView(e.target.value)
              setSelected([])
            }}
          >
            <option value="enrolled">Enrolled</option>
            <option value="available">Not enrolled</option>
            <option value="all">Everyone</option>
          </select>
        </div>
      )}
      <div className="between">
        <div className="row-actions">
          {!student && view === 'enrolled' && (
            <button onClick={() => setView('available')}>
              <UserPlus size={16} />
              Add students
            </button>
          )}
          {!!available.length && (
            <>
              <button
                className="secondary small"
                onClick={() => setSelected(selected.length === available.length ? [] : available)}
              >
                {selected.length === available.length ? 'Clear selection' : 'Select all shown'}
              </button>
              <button
                disabled={!selected.length || act.busy}
                onClick={() => update({ students: selected, enroll: true })}
              >
                <UserCheck size={16} />
                Assign selected ({selected.length})
              </button>
            </>
          )}
        </div>
        <Export
          name="class-list"
          labels={['Course', 'Student', 'Email', 'Account', 'Lessons completed', 'Test attempts']}
          rows={assigned.map((s) => [
            course.title,
            s.name,
            s.email,
            s.active ? 'Active' : 'Suspended',
            s.completed,
            s.attempts,
          ])}
        >
          Class list CSV
        </Export>
      </div>
      {act.feedback}
      <div className="panel rows">
        {shown.map((s) => (
          <div key={s.id} className="student-line between">
            <div className="row-actions">
              {s.active && !s.enrolled && (
                <input
                  type="checkbox"
                  aria-label={'Select ' + s.name}
                  checked={selected.includes(s.id)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked ? [...selected, s.id] : selected.filter((x) => x !== s.id)
                    )
                  }
                />
              )}
              <Person person={s} />
            </div>
            {s.enrolled ? (
              <div className="row-actions">
                <span>
                  {s.completed}/{course.lessons_count} lessons · {s.attempts} tests
                  {!s.active && ' · Suspended'}
                </span>
                <button
                  className="secondary small"
                  disabled={act.busy}
                  onClick={() => update({ students: [s.id], enroll: false })}
                >
                  Remove<span className="sr-only"> {s.name}</span>
                </button>
              </div>
            ) : s.active ? (
              <button
                className="secondary small"
                onClick={() => update({ students: [s.id], enroll: true })}
                disabled={act.busy}
              >
                Assign<span className="sr-only"> {s.name}</span>
              </button>
            ) : (
              <span>Suspended</span>
            )}
          </div>
        ))}
        {!shown.length && (
          <p>
            No students in this view. <Link to="/admin/students?new=1">Add a student account</Link>
          </p>
        )}
      </div>
    </>
  )
}
export function Enrolments() {
  return (
    <>
      <PageHeading
        eyebrow="Class management"
        title="Course enrolments"
        action={
          <Link className="button secondary" to="/admin/students">
            <UsersRound size={18} />
            Student directory
          </Link>
        }
      >
        Select a course to manage its class list and access rules.
      </PageHeading>
      <CourseChoice>{(course) => <Roster course={course} />}</CourseChoice>
    </>
  )
}
