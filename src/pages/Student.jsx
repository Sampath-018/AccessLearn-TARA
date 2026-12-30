import { courseLanguage, courseStudioPath } from '../../shared/course-studio.mjs'
import { programLanguages } from '../../shared/studio.mjs'
import Listen from '../components/Listen'
import { useEffect, useState, useRef } from 'react'
import {useAiraControl,useAiraValue,waitForAira} from '../components/aira-controls'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  PageHeading,
  State,
  Stat,
  Progress,
  Feedback,
  percentage,
  formatDate,
} from '../components/Common'
import { CourseCard } from '../components/CourseCard'
import { useLearning } from '../hooks/useLearning'
import { useResource } from '../hooks/useResource'
import { api } from '../services/api'
import { refreshLearning, sessionChanged, clearSession } from '../store'
import { DEMO, EDITION } from '../config'
import GoogleSignIn from '../components/GoogleSignIn'
export function Overview({ onlyCourses = false, onlyProgress = false }) {
  const dispatch = useDispatch(),
    data = useSelector((s) => s.learning),
    user = useSelector((s) => s.auth.user)
  useEffect(() => {
    dispatch(refreshLearning())
  }, [dispatch])
  const count = data.courses.reduce((n, c) => n + c.lessons_count, 0)
  return (
    <>
      <PageHeading
        eyebrow="Student workspace"
        title={
          onlyCourses
            ? 'My courses'
            : onlyProgress
              ? 'Your progress'
              : 'Welcome, ' + user.name.split(' ')[0]
        }
        action={
          <Link className="button" to="/courses">
            Browse courses
          </Link>
        }
      />
      <State
        loading={data.status === 'loading'}
        error={data.error}
        retry={() => dispatch(refreshLearning())}
      />
      {!onlyCourses && (
        <div className="stats-grid">
          <Stat value={data.courses.length} label="Enrolled courses" />
          <Stat value={data.completed.length} label="Lessons completed" />
          <Stat value={data.attemptCount ?? data.results.length} label="Quiz attempts" />
        </div>
      )}
      {!onlyCourses && !onlyProgress && (
        <div className="practice-strip">
          <div>
            <strong>Put a lesson into practice</strong>
            <span>Write code, run it and keep your project here.</span>
          </div>
          <Link className="button" to="/studio" reloadDocument>
            Open code studio →
          </Link>
        </div>
      )}
      {onlyProgress ? (
        <div className="panel">
          <h2>Course completion</h2>
          {data.courses.map((c) => (
            <Progress key={c.id} label={c.title} value={percentage(c)} />
          ))}
          <p className="muted">
            Progress counts marked-complete lessons in published courses. Quiz outcomes are reported
            separately.
          </p>
        </div>
      ) : (
        <div className="course-grid">
          {data.courses.map((c) => (
            <CourseCard key={c.id} course={c} student />
          ))}
        </div>
      )}
      {!data.courses.length && data.status === 'ready' && (
        <div className="panel empty">
          <h2>Your learning starts here</h2>
          <p>Enroll in a course to see it in this workspace.</p>
          <Link className="button" to="/courses">
            Choose a course
          </Link>
        </div>
      )}
      {!onlyCourses && !onlyProgress && data.courses.length > 0 && (
        <div className="panel">
          <Progress
            value={count ? (data.completed.length / count) * 100 : 0}
            label="Overall lesson progress"
          />
          <Link to="/student/results">Review quiz results →</Link>
        </div>
      )}
    </>
  )
}
export function Module() {
  const { id } = useParams(),
    state = useResource('/modules/' + id)
  if (!state.data) return <State {...state} retry={state.reload} />
  const { module: m, course } = state.data
  return (
    <>
      <PageHeading eyebrow={course.title} title={m.title} />
      <div className="panel">
        <ol className="lesson-list">
          {m.lessons.map((l) => (
            <li key={l.id}>
              <Link to={'/student/lessons/' + l.id}>{l.title}</Link>
            </li>
          ))}
        </ol>
        {m.quiz && (
          <Link className="button" to={'/student/quizzes/' + m.quiz.id}>
            Take quiz
          </Link>
        )}
        <p>
          <Link to={'/student/courses/' + course.id}>Back to course</Link>
        </p>
      </div>
    </>
  )
}
function LessonBody({content}) {
  const [copied,setCopied]=useState(false)
  const blocks=content.split(/(```\n[\s\S]*?\n```)/).flatMap(part=>part.startsWith('```\n')?[{code:part.slice(4,-4)}]:part.split(/\n\n+/).filter(p=>p.trim()).map(text=>({text})))
  async function copy(code){
    try{await navigator.clipboard.writeText(code);setCopied(true)}
    catch{setCopied(false)}
  }
  useEffect(()=>{setCopied(false)},[content])
  return <div className="lesson-body">{blocks.map((block,i)=>{
    if(block.code!==undefined)return <div className="lesson-example" key={i}>
      <div className="lesson-example-bar"><strong>Source code</strong><button type="button" onClick={()=>copy(block.code)}>{copied?'Copied':'Copy code'}</button></div>
      <pre className="lesson-code" tabIndex={0} aria-label="Example source code"><code>{block.code}</code></pre>
    </div>
    const section=block.text.match(/^(Learning objective|Concept|Worked example|Expected output|Common mistakes|Practice|Key takeaway):\s*([\s\S]*)$/)
    if(!section)return <p key={i}>{block.text}</p>
    const [,heading,body]=section
    return <section key={i} className={'lesson-section lesson-'+heading.toLowerCase().replace(/ /g,'-')}><h2>{heading}</h2>{heading==='Expected output'?<pre className="lesson-output" tabIndex={0}>{body}</pre>:<p>{body}</p>}</section>
  })}</div>
}
export function Lesson() {
  const { id } = useParams(),
    state = useResource('/lessons/' + id),
    learning = useLearning()
  const preferences = useSelector((s) => s.accessibility)
  const [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    setMessage('')
    setError('')
  }, [id])
  const videoRef=useRef(null)
  useAiraControl('lesson.video',async (action,signal)=>{
    const video=videoRef.current
    if(!video)throw new Error('This lesson has no playable video.')
    signal?.throwIfAborted()
    if(action==='play')await video.play()
    else if(action==='pause')video.pause()
    else throw new Error('Unsupported video action.')
    await waitForAira(()=>video.paused===(action==='pause'),signal)
    return action==='play'?'Lesson video playing.':'Lesson video paused.'
  })
  const completed = learning.completed.includes(id)
  async function complete() {
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await api('/lessons/' + id + '/progress', { method: 'PUT', body: { completed: !completed } })
      await learning.refresh()
      setMessage(
        completed ? 'Lesson marked incomplete.' : 'Lesson complete. Your progress has been saved.'
      )
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (!state.data) return <State {...state} retry={state.reload} />
  const l = state.data.lesson
  const course = learning.courses.find((c) => c.id === l.course_id)
  const index = course?.lessons?.findIndex((item) => item.id === id) ?? -1
  const previous = index > 0 ? course.lessons[index - 1] : null
  const next = index >= 0 ? course.lessons[index + 1] : null
  const quiz = course?.quizzes?.find((q) => q.module_id === l.module_id)
  return (
    <>
      <PageHeading eyebrow={l.module_title} title={l.title}>
        {index >= 0 && 'Lesson ' + (index + 1) + ' of ' + course.lessons.length + ' · ' + course.title}
      </PageHeading>
      <article className="panel reading lesson-reading">
        <Listen text={l.title + '. ' + l.content} rate={preferences.voiceRate} />
        <LessonBody content={l.content} />
        {l.video_url && (
          <>
            <video
              ref={videoRef}
              key={l.video_url + preferences.captionsEnabled}
              controls
              preload="metadata"
              aria-label={l.title + ' video'}
              crossOrigin={l.captions_url?.startsWith('https:') ? 'anonymous' : undefined}
            >
              <source src={l.video_url} />
              {l.captions_url && (
                <track
                  kind="captions"
                  src={l.captions_url}
                  srcLang="en"
                  label="English"
                  default={preferences.captionsEnabled}
                />
              )}
            </video>
            {!l.captions_url && (
              <p className="notice">
                Captions have not been supplied for this video. Review its transcript and report the
                missing captions.
              </p>
            )}
          </>
        )}
        {l.transcript && (
          <details key={l.id} open={preferences.captionsEnabled || preferences.openTranscripts}>
            <summary>Lesson transcript</summary>
            <div>
              {l.transcript.split(/\n\n+/).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </details>
        )}
        <div className="practice-strip">
          <div>
            <strong>Try it yourself</strong>
            <span>Keep this lesson open while you practise.</span>
          </div>
          <Link className="button" to={courseStudioPath(l.course_id,l.id)} reloadDocument target="_blank" rel="noopener">
            Open {courseLanguage(l.course_id)?programLanguages[courseLanguage(l.course_id)].label+' Code':'Code'} Studio in a new tab
          </Link>
        </div>
        <div className="lesson-footer">
          <button onClick={complete} disabled={busy || learning.status !== 'ready' || index < 0}>
            {busy ? 'Saving…' : completed ? 'Completed — mark incomplete' : 'Mark lesson complete'}
          </button>
          <Link to={'/student/courses/' + l.course_id}>Back to course</Link>
        </div>
        <Feedback error={learning.error ? '' : error} message={message} />
        <State error={learning.error} retry={learning.reload} />
        <nav className="lesson-links" aria-label="Lesson navigation">
          {previous && (
            <Link to={'/student/lessons/' + previous.id}>
              ← Previous lesson<span className="sr-only"> {previous.title}</span>
            </Link>
          )}
          {quiz && next?.module_id !== l.module_id && (
            <Link to={'/student/quizzes/' + quiz.id}>Take module quiz</Link>
          )}
          {next && <Link to={'/student/lessons/' + next.id}>Next lesson · {next.title} →</Link>}
        </nav>
      </article>
    </>
  )
}
function attemptId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID()
  return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16)
  )
}
export function Quiz() {
  const { id } = useParams(),
    state = useResource('/quizzes/' + id),
    navigate = useNavigate(),
    dispatch = useDispatch()
  const [answers, setAnswers] = useState({}),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [requestId, setRequestId] = useState(attemptId)
  useEffect(() => {
    setAnswers({})
    setError('')
    setRequestId(attemptId())
  }, [id])
  async function submit(e,signal) {
    e?.preventDefault()
    const missing = state.data.quiz.questions.findIndex((q) => !answers[q.id])
    if (missing >= 0) {
      setError('Answer question ' + (missing + 1) + ' before submitting.')
      e?.currentTarget.querySelectorAll('fieldset')[missing].querySelector('input')?.focus()
      return
    }
    setBusy(true)
    setError('')
    try {
      const { result } = await api('/quizzes/' + id + '/submit', {
        method: 'POST',signal,
        body: {
          requestId,
          answers: Object.entries(answers).map(([questionId, optionId]) => ({ questionId, optionId })),
        },
      })
      dispatch(refreshLearning())
      navigate('/student/results/' + result.id)
      return result
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (!state.data) return <State {...state} retry={state.reload} />
  const q = state.data.quiz
  return (
    <>
      <PageHeading eyebrow="Knowledge check" title={q.title}>
        Answer every question. Pass mark: {q.pass_percent}%.{' '}
        {DEMO
          ? 'This demo calculates results temporarily.'
          : 'Your answers are marked and saved when you submit.'}
      </PageHeading>
      <form className="panel reading" onSubmit={submit}>
        {q.questions.map((question, i) => (
          <fieldset className="question" key={question.id}>
            <legend>
              {i + 1}. {question.prompt}
            </legend>
            {question.options.map((o) => (
              <label
                className={'answer ' + (answers[question.id] === o.id ? 'selected' : '')}
                key={o.id}
              >
                <input
                  type="radio"
                  disabled={busy}
                  name={question.id}
                  value={o.id}
                  checked={answers[question.id] === o.id}
                  onChange={() => {
                    setError('')
                    setAnswers((a) => ({ ...a, [question.id]: o.id }))
                    setRequestId(attemptId())
                  }}
                />
                {o.text}
              </label>
            ))}
          </fieldset>
        ))}
        <Feedback error={error} />
        <button disabled={busy}>{busy ? 'Submitting…' : 'Submit quiz'}</button>
      </form>
    </>
  )
}
export function Results() {
  const dispatch = useDispatch(),
    data = useSelector((s) => s.learning)
  useEffect(() => {
    dispatch(refreshLearning())
  }, [dispatch])
  return (
    <>
      <PageHeading eyebrow="Your learning record" title="Quiz results" />
      <State
        loading={data.status === 'loading'}
        error={data.error}
        retry={() => dispatch(refreshLearning())}
      />
      <div className="panel">
        {data.results.length ? (
          <div className="result-list">
            {data.results.map((r) => (
              <article key={r.id}>
                <div>
                  <h2>
                    <Link to={'/student/results/' + r.id}>{r.quiz_title}</Link>
                  </h2>
                  <span className="muted">{formatDate(r.created_at)}</span>
                </div>
                <strong className="score">
                  {Number(r.percentage)}%<span>{r.passed ? 'Passed' : 'Keep practicing'}</span>
                </strong>
              </article>
            ))}
          </div>
        ) : (
          <p>No attempts yet. Complete a course quiz to record a result.</p>
        )}
        <p className="muted">
          Shows the most recent 200 attempts. Retaking a quiz creates another record.
        </p>
      </div>
    </>
  )
}
export function Result() {
  const { id } = useParams(),
    state = useResource('/results/' + id)
  if (!state.data) return <State {...state} retry={state.reload} />
  const r = state.data.result
  return (
    <>
      <PageHeading eyebrow="Quiz result" title={r.quiz_title} />
      <div className="panel reading">
        <div className="result-hero">
          <strong>{Number(r.percentage)}%</strong>
          <span>
            {r.score} / {r.total} correct · {r.passed ? 'Passed' : 'Keep practicing'}
          </span>
        </div>
        {r.answers.map((a, i) => (
          <section key={i} className="answer-review">
            <h2>
              {i + 1}. {a.question}
            </h2>
            <p>Your answer: {a.selected}</p>
            <p>
              <strong>{a.isCorrect ? 'Correct' : 'Not correct'}</strong>
              {!a.isCorrect && ' — correct answer: ' + a.correct}
            </p>
          </section>
        ))}
        <p className="muted">This result keeps a snapshot of the questions at submission time.</p>
        <div className="button-row">
          <Link className="button secondary" to="/student/quizzes">
            My quizzes
          </Link>
          <Link to="/student/results">All results →</Link>
        </div>
      </div>
    </>
  )
}
export function Profile() {
  const user = useSelector((s) => s.auth.user),
    dispatch = useDispatch(),
    navigate = useNavigate(),
    [name, setName] = useState(user.name),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [password, setPassword] = useState({ currentPassword: '', newPassword: '' })
    const google=useResource(EDITION>=9&&user.role==='student'?'/auth/google/status':null)
  useEffect(()=>{setName(user.name)},[user.name])
  useAiraValue("profile.name",name,setName,"Full name",{kind:"text",aliases:["name","display name"],validate:v=>typeof v==="string"&&v.trim().length>=2&&v.length<=100})
  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const data = await api('/profile', { method: 'PATCH', body: { name } })
      dispatch(sessionChanged(data.user))
      setMessage('Profile saved.')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function change(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/profile/password', { method: 'POST', body: password })
      clearSession()
      navigate('/login')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <PageHeading eyebrow="Account" title="Your profile" />
      <div className="settings-grid">
        <form className="panel stack" onSubmit={save}>
          <h2>Personal details</h2>
          <label>
            Full name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              minLength="2"
              maxLength="100"
              required
              autoComplete="name"
            />
          </label>
          <label>
            Email
            <input value={user.email} readOnly type="email" />
          </label>
          <button disabled={busy}>Save profile</button>
        </form>
          {!DEMO && (user.role!=='student'||EDITION<9||google.data?.passwordAvailable!==false&&!google.loading) && (
          <form className="panel stack" onSubmit={change}>
            <h2>Change password</h2>
            <label>
              Current password
              <input
                value={password.currentPassword}
                onChange={(e) => setPassword((p) => ({ ...p, currentPassword: e.target.value }))}
                type="password"
                autoComplete="current-password"
                required
                maxLength="128"
              />
            </label>
            <label>
              New password
              <input
                value={password.newPassword}
                onChange={(e) => setPassword((p) => ({ ...p, newPassword: e.target.value }))}
                type="password"
                autoComplete="new-password"
                required
                minLength="12"
                maxLength="128"
              />
            </label>
            <p className="muted">At least 12 characters. Changing it signs you out on every device.</p>
            <button disabled={busy}>Change password and sign out</button>
          </form>
        )}
          {EDITION>=9&&user.role==='student'&&<section className="panel stack"><h2>Google sign-in</h2>{google.error?<State error={google.error} retry={google.reload}/>:google.loading?<State loading/>:<GoogleSignIn link status={google.data}/>}</section>}
      </div>
      <Feedback error={error} message={message} />
    </>
  )
}
