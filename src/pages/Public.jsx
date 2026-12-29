import { Prism } from '../components/Prism'
import { Eye, EyeOff, Code2, Play, RotateCcw, Search, SlidersHorizontal, ArrowUpRight } from 'lucide-react'
import { useState } from 'react'
import { useAiraValue } from '../components/aira-controls'
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { PageHeading, State, Feedback, percentage, Progress, Arrow } from '../components/Common'
import { CourseCard } from '../components/CourseCard'
import { useLearning } from '../hooks/useLearning'
import { useResource } from '../hooks/useResource'
import { api } from '../services/api'
import { DEMO, EDITION } from '../config'
import { sessionChanged, clearLearning, setPreferences } from '../store'
import GoogleSignIn, {googleMessages} from '../components/GoogleSignIn'
export function Home() {
  const state = useResource('/courses')
  const user = useSelector((s) => s.auth.user)
  const courses = state.data?.courses || []
  const [count, setCount] = useState(0)
  return (
    <>
      <section className="home-stage">
        <div>
          <p className="stage-kicker">
            <span /> Web development lab
          </p>
          <h1 id="page-title" tabIndex="-1">
            Build a web <em>everyone</em> can use.
          </h1>
          <p className="stage-copy">
            Learn accessible design and React in short lessons. Practise in the code studio and check
            your progress with quizzes.
          </p>
          <div className="button-row">
            <Link
              className="button stage-primary"
              to={user ? '/' + user.role + '/dashboard' : '/courses'}
            >
              {user ? 'Open my workspace' : 'Explore courses'} <Arrow />
            </Link>
            <Link className="button stage-secondary" to="/studio" reloadDocument>
              <Code2 size={19} /> Open code studio
            </Link>
          </div>
        </div>
        <Prism />
      </section>
      <section aria-labelledby="course-heading">
        <div className="section-heading">
          <h2 id="course-heading">Featured courses</h2>
          <Link to="/courses">
            All courses <Arrow />
          </Link>
        </div>
        <State {...state} retry={state.reload} />
        {state.data &&
          (courses.length ? (
            <div className="course-grid">
              {courses.slice(0, 3).map((c) => (
                <CourseCard key={c.id} course={c} />
              ))}
            </div>
          ) : (
            <p className="panel">No courses are published yet.</p>
          ))}
      </section>
      <section className="home-lab panel">
        <div>
          <p className="eyebrow">Interactive example</p>
          <h2>A button you can test</h2>
          <p>
            Try the counter with a mouse or the Space key. Open the accessible counter starter in Code
            studio to change how it works.
          </p>
          <Link to="/studio" reloadDocument>
            Try a web project →
          </Link>
        </div>
        <div className="mini-editor">
          <div className="mini-header">
            <span className="dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            app.js{' '}
            <Link to="/studio" reloadDocument aria-label="Go to code studio">
              <ArrowUpRight size={20} />
            </Link>
          </div>
          <div className="mini-lines">
            <code>
              <b>let</b> count = <strong>0</strong>
            </code>
            <code>
              add.onclick = <b>() =&gt;</b> {'{'}
            </code>
            <code>
              {' '}
              count<b>++</b>
            </code>
            <code>
              {' '}
              output.value = <strong>count</strong>
            </code>
            <code>{'}'}</code>
          </div>
          <div className="mini-preview">
            <span>
              Clicks <output aria-live="polite">{count}</output>
            </span>
            <button onClick={() => setCount((n) => n + 1)}>
              <Play size={14} fill="currentColor" />
              Add one
            </button>
            <button className="reset-mini" aria-label="Reset click count" onClick={() => setCount(0)}>
              <RotateCcw size={16} />
            </button>
          </div>
        </div>
      </section>
    </>
  )
}
export function Courses() {
  const state = useResource('/courses')
  const [query, setQuery] = useState(''),
    [level, setLevel] = useState(''),
    [sort, setSort] = useState('')
  useAiraValue('catalogue.query',query,setQuery,'Course search',{kind:'text',aliases:['search courses','search']})
  useAiraValue('catalogue.level',level,setLevel,'Course level',{kind:'select',options:[{label:'All levels',value:''},...['Beginner','Intermediate','Advanced'].map(v=>({label:v,value:v}))]})
  useAiraValue('catalogue.sort',sort,setSort,'Course sorting',{kind:'select',aliases:['sort courses'],options:[{label:'Default order',value:''},{label:'Title A-Z',value:'alphabetical'},{label:'Fewest lessons',value:'short'}]})
  const courses = state.data?.courses || []
  const visible = courses.filter(
    (c) =>
      (!level || c.level === level) &&
      (c.title + ' ' + c.description).toLowerCase().includes(query.trim().toLowerCase())
  )
  if (sort === 'alphabetical') visible.sort((a, b) => a.title.localeCompare(b.title))
  if (sort === 'short') visible.sort((a, b) => a.lessons_count - b.lessons_count)
  function clear() {
    setLevel('')
    setQuery('')
    setSort('')
  }
  return (
    <div className="catalogue">
      <PageHeading
        eyebrow="Learning catalogue"
        title="Find your next course"
        action={
          <Link className="button secondary" to="/accessibility">
            <SlidersHorizontal size={17} /> Reading preferences
          </Link>
        }
      >
        Preview the lessons and quizzes before you enroll.
      </PageHeading>
      <div role="search" className="course-filters">
        <label className="search-field">
          <Search size={18} />
          <input
            type="search"
            aria-label="Search courses"
            placeholder="Search courses or topics"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select aria-label="Course level" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">All levels</option>
          {['Beginner', 'Intermediate', 'Advanced'].map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <select aria-label="Sort courses" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="">Default order</option>
          <option value="alphabetical">Title A–Z</option>
          <option value="short">Fewest lessons</option>
        </select>
      </div>
      <State {...state} retry={state.reload} />
      {state.data && (
        <>
          <div className="section-heading filter-summary">
            <span role="status">
              {visible.length} of {courses.length} courses
            </span>
            {(level || query || sort) && (
              <button className="text-button" onClick={clear}>
                Clear filters
              </button>
            )}
          </div>
          {visible.length ? (
            <div className="course-grid">
              {visible.map((c) => (
                <CourseCard key={c.id} course={c} />
              ))}
            </div>
          ) : (
            <p className="panel">
              {courses.length
                ? 'No matching courses. Try a different topic or clear the filters.'
                : 'No courses are published yet.'}
            </p>
          )}
        </>
      )}
    </div>
  )
}

export function CourseDetails({ student = false }) {
  const { id } = useParams(),
    state = useResource('/courses/' + id),
    auth = useSelector((s) => s.auth)
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    navigate = useNavigate()
  const isStudent = auth.user?.role === 'student'
  const learning = useLearning(isStudent)
  const record = isStudent && learning.courses.find((c) => c.id === id)
  const next = record?.lessons?.find((l) => !l.completed)
  async function enroll() {
    if (!auth.user) {
      navigate('/login', { state: { returnTo: '/courses/' + id } })
      return
    }
    setBusy(true)
    setError('')
    try {
      await api('/courses/' + id + '/enroll', { method: 'POST', body: {} })
      if (student) await learning.refresh()
      else navigate('/student/courses/' + id)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (!state.data) return <State {...state} retry={state.reload} />
  const c = state.data.course
  function actions() {
    if (EDITION === 3) return <p className="notice">Enrollment: To be done.</p>
    if (auth.status === 'loading') return <p role="status">Checking your session…</p>
    if (auth.user?.role === 'admin')
      return (
        <Link className="button" to={'/admin/courses/' + id}>
          Manage course
        </Link>
      )
    if (isStudent && (learning.loading || learning.error))
      return <State {...learning} retry={learning.reload} />
    if (!record && c.assigned_only)
      return (
        <p className="notice">
          This course is assigned by an administrator.{' '}
          {auth.user ? (
            'Ask your administrator for access.'
          ) : (
            <Link to="/login" state={{ returnTo: '/courses/' + id }}>
              Sign in to check your access
            </Link>
          )}
        </p>
      )
    if (!record)
      return (
        <>
          <p>
            {auth.user
              ? 'Enroll to open the lessons and save your progress.'
              : 'Sign in or create a student account to enroll.'}
          </p>
          <button onClick={enroll} disabled={busy}>
            {busy ? 'Saving…' : auth.user ? 'Enroll in this course' : 'Sign in to enroll'}
          </button>
        </>
      )
    return (
      <>
        <Progress
          value={percentage(record)}
          label={record.completed_count + ' of ' + record.lessons_count + ' lessons'}
        />
        {next ? (
          <>
            <p>Up next · {next.title}</p>
            <Link className="button" to={'/student/lessons/' + next.id}>
              {record.completed_count ? 'Resume lesson' : 'Start lesson'} <Arrow />
            </Link>
          </>
        ) : (
          <p>
            {record.lessons_count
              ? 'All lessons complete. Review a lesson or take a module quiz below.'
              : 'No lessons have been published yet.'}
          </p>
        )}
        <Link to="/student/progress">View learning progress</Link>
      </>
    )
  }
  return (
    <>
      <PageHeading
        eyebrow={c.level + ' / ' + c.lessons_count + (c.lessons_count === 1 ? ' lesson' : ' lessons')}
        title={c.title}
      >
        {c.description}
      </PageHeading>
      <div className="split-layout">
        <div>
          {c.modules.length === 0 && <p className="notice">No modules have been published yet.</p>}
          {c.modules.map((m, i) => (
            <section key={m.id} className="panel module">
              <p className="eyebrow">Module {i + 1}</p>
              <h2>{record ? <Link to={'/student/modules/' + m.id}>{m.title}</Link> : m.title}</h2>
              <ol className="lesson-list">
                {m.lessons.map((l) => (
                  <li key={l.id}>
                    {record ? (
                      <>
                        <Link to={'/student/lessons/' + l.id}>{l.title}</Link>
                        {learning.completed.includes(l.id) && (
                          <span className="pill done">Completed</span>
                        )}
                      </>
                    ) : (
                      l.title
                    )}
                  </li>
                ))}
              </ol>
              {m.quiz &&
                (record ? (
                  <Link className="button secondary" to={'/student/quizzes/' + m.quiz.id}>
                    Take module quiz<span className="sr-only"> for {m.title}</span>
                  </Link>
                ) : (
                  <p className="muted">Includes a knowledge check</p>
                ))}
            </section>
          ))}
        </div>
        <aside className="panel course-aside stack">
          <h2>
            {record
              ? 'Your progress'
              : auth.user?.role === 'admin'
                ? 'Course management'
                : 'Start learning'}
          </h2>
          {actions()}
          <Feedback error={error} />
        </aside>
      </div>
    </>
  )
}
export function About() {
  return (
    <>
      <PageHeading eyebrow="Project 681" title="About AccessLearn" />
      <div className="panel reading">
        <h2>Accessible learning, supported by predictable state</h2>
        <p>
          This academic e-learning application connects component-based React interfaces with Redux
          Toolkit state. Express and PostgreSQL support accounts, learning records and preferences in the
          backend milestones.
        </p>
        <h2>What is being evaluated?</h2>
        <p>
          The project studies how consistent interface state and measured optimizations support an
          accessible mobile learning experience. Automated checks are combined with manual keyboard and
          screen-reader evaluation.
        </p>
        <h2>Limits of the evidence</h2>
        <p>
          This application does not claim WCAG certification. Performance timings and network sizes do
          not measure battery consumption. Any energy claim requires a separate, documented device
          experiment.
        </p>
        <p>
          Sample course content is for demonstration. College contact and social details must be
          configured before publication.
        </p>
      </div>
    </>
  )
}
export function AuthPage({ register = false }) {
  const [visible,reveal]=useState(false)
  const location = useLocation()
  const requested = location.state?.returnTo
  const returnTo =
    typeof requested === 'string' &&
    /^\/(?:courses\/[a-f0-9-]{36}|student(?:\/[a-z0-9-]+)*)$/i.test(requested)
      ? requested
      : null
  const navigate = useNavigate(),
    dispatch = useDispatch(),
    auth = useSelector((s) => s.auth),
    meta = useResource('/meta')
  const [form, setForm] = useState({ name: '', email: '', password: '' }),
    [error, setError] = useState(()=>{const code=new URLSearchParams(location.search).get('google');return Object.hasOwn(googleMessages,code)?googleMessages[code]:''}),
    [busy, setBusy] = useState(false)
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  async function submit(event, role) {
    event?.preventDefault()
    setBusy(true)
    setError('')
    try {
      const body = DEMO ? { role } : register ? form : { email: form.email, password: form.password }
      const { user } = await api(register && !DEMO ? '/auth/register' : '/auth/login', {
        method: 'POST',
        body,
      })
      dispatch(clearLearning())
      dispatch(sessionChanged(user))
      if (EDITION >= 5 || DEMO) {
        try {
          dispatch(setPreferences((await api('/preferences')).preferences))
        } catch {
          // The session is already valid. Preferences can be loaded later.
        }
      }
      navigate(user.role === 'student' && returnTo ? returnTo : '/' + user.role + '/dashboard', {
        replace: true,
      })
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="auth-layout">
      <div>
        <Prism />
        <p className="eyebrow">AccessLearn</p>
        <h1 id="page-title" tabIndex="-1">
          {register ? 'Create your student account.' : 'Welcome back to learning.'}
        </h1>
        <p>
          {returnTo
            ? 'Once you sign in, we’ll take you back to your selection.'
            : 'Access your courses, results and reading preferences.'}
        </p>
        <Link to="/courses">Browse courses first →</Link>
      </div>
      <section className="panel auth-panel">
        {DEMO ? (
          <>
            <h2>Open a demo workspace</h2>
            <p>
              Base Version uses temporary in-memory data. No password or real account is created.
              Reloading resets the demo.
            </p>
            <div className="stack">
              <button onClick={(e) => submit(e, 'student')} disabled={busy}>
                Open student demo
              </button>
              <button className="secondary" onClick={(e) => submit(e, 'admin')} disabled={busy}>
                Open admin demo
              </button>
            </div>
          </>
        ) : (
          <>
            <h2>{register ? 'Student registration' : 'Sign in'}</h2>
            <form onSubmit={submit} className="stack">
              {register && (
                <label>
                  Full name
                  <input
                    autoComplete="name"
                    required
                    minLength="2"
                    maxLength="100"
                    value={form.name}
                    onChange={(e) => set('name', e.target.value)}
                  />
                </label>
              )}
              <label>
                Email
                <input
                  type="email"
                  autoComplete="email"
                  required
                  maxLength="254"
                  value={form.email}
                  onChange={(e) => set('email', e.target.value)}
                />
              </label>
              <div className="password-wrap"><label htmlFor="auth-password">Password</label><div className="password-row"><input id="auth-password" type={visible?"text":"password"}
                  autoComplete={register ? 'new-password' : 'current-password'}
                  required
                  minLength={register?12:1}
                  maxLength="128"
                  value={form.password}
                  onChange={(e) => set('password', e.target.value)}
                  aria-describedby="password-help" />
<button type="button" aria-label={visible?"Hide password":"Show password"} title={visible?"Hide password":"Show password"} onClick={()=>reveal(v=>!v)}>{visible?<EyeOff size={20}/>:<Eye size={20}/>}</button></div></div>
              <p id="password-help" className="muted">
                {register
                  ? 'Use at least 12 characters for your student password.'
                  : 'Use your student or administrator account.'}
              </p>
              <button disabled={busy || (register && meta.data?.registration === false)}>
                {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
              </button>
              {register && meta.data?.registration === false && (
                <p role="status">Registration is currently closed.</p>
              )}
            </form>
            {EDITION>=9&&<><div className="auth-divider"><span>or</span></div><GoogleSignIn returnTo={returnTo} disabled={busy}/></>}
            <p>
              {register ? 'Already registered?' : 'New student?'}{' '}
              <Link to={register ? '/login' : '/register'} state={{ returnTo }}>
                {register ? 'Sign in' : 'Create an account'}
              </Link>
            </p>
          </>
        )}
        <Feedback error={error} />
        {!register && !DEMO && (
          <details className="admin-help">
            <summary>Forgot your local demo admin password?</summary>
            <p>
              Stop the demo with Ctrl+C. Open RUN_DEMO.cmd, choose 3 and enter the email for your
              existing demo admin. Set your new password there.
            </p>
            <p>For a hosted account, contact the site owner.</p>
          </details>
        )}
        {auth.user && <Link to={'/' + auth.user.role + '/dashboard'}>Continue to your workspace</Link>}
      </section>
    </div>
  )
}
