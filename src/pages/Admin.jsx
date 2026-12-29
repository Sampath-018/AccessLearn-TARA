import {useAiraValue} from '../components/aira-controls'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../services/api'
import { useResource } from '../hooks/useResource'
import { PageHeading, State, Feedback, formatDate } from '../components/Common'
const blankCourse = {
  assigned_only: false,
  title: '',
  description: '',
  level: 'Beginner',
  published: false,
}
function CourseFields({ value, set }) {
  return (
    <>
      <label>
        Course title
        <input
          value={value.title}
          onChange={(e) => set({ ...value, title: e.target.value })}
          minLength="2"
          maxLength="160"
          required
        />
      </label>
      <label>
        Description
        <textarea
          value={value.description}
          onChange={(e) => set({ ...value, description: e.target.value })}
          minLength="10"
          maxLength="3000"
          required
          rows="3"
        />
      </label>
      <label>
        Level
        <select value={value.level} onChange={(e) => set({ ...value, level: e.target.value })}>
          {['Beginner', 'Intermediate', 'Advanced'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label className="check-row">
        <input
          type="checkbox"
          checked={value.published}
          onChange={(e) => set({ ...value, published: e.target.checked })}
        />
        Published — visible to students
      </label>
      {'assigned_only' in value && (
        <label className="check-row">
          <input
            type="checkbox"
            checked={value.assigned_only}
            onChange={(e) => set({ ...value, assigned_only: e.target.checked })}
          />
          Restrict enrolment to students assigned by an administrator
        </label>
      )}
    </>
  )
}
export function ContentIndex({ section = 'Courses' }) {
  const [params] = useSearchParams()
  const state = useResource('/admin/courses'),
    [query, setQuery] = useState(''),
    [visibility, setVisibility] = useState(''),
    [form, setForm] = useState(blankCourse),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    navigate = useNavigate()
  useAiraValue('admin.courses.query',query,setQuery,'Managed course search',{kind:'text'})
  useAiraValue('admin.courses.visibility',visibility,setVisibility,'Publication status',{kind:'select',options:[{label:'All courses',value:''},{label:'Published',value:'published'},{label:'Drafts',value:'draft'}]})
  const visible = (state.data?.courses || []).filter(
    (c) =>
      (!visibility || (visibility === 'published') === c.published) &&
      c.title.toLowerCase().includes(query.trim().toLowerCase())
  )
  async function create(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { id } = await api('/admin/courses', { method: 'POST', body: form })
      navigate('/admin/courses/' + id)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <PageHeading eyebrow="Content management" title={section}>
        Create a course, organise its lessons, set a test and publish it when ready.
      </PageHeading>
      {section === 'Courses' && (
        <details className="panel new-course" open={params.has('new') || undefined}>
          <summary>Create a new course</summary>
          <form onSubmit={create} className="stack">
            <CourseFields value={form} set={setForm} />
            <Feedback error={error} />
            <button disabled={busy}>Create course</button>
          </form>
        </details>
      )}
      <div className="course-filters" role="search">
        <input
          type="search"
          placeholder="Find a course"
          aria-label="Find a course"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="Publication status"
          value={visibility}
          onChange={(e) => setVisibility(e.target.value)}
        >
          <option value="">All courses</option>
          <option value="published">Published</option>
          <option value="draft">Drafts</option>
        </select>
      </div>
      <State {...state} retry={state.reload} />
      {state.data && (
        <p className="muted" role="status">
          {visible.length} of {state.data.courses.length} courses
        </p>
      )}
      {state.data && (
        <div className="content-list">
          {visible.map((c) => (
            <article className="panel" key={c.id}>
              <div>
                <span className="pill">{c.published ? 'Published' : 'Draft'}</span>
                <h2>{c.title}</h2>
                <p>
                  {c.lessons_count} lessons · {c.level}
                  {c.assigned_only ? ' · Assigned students only' : ''}
                </p>
              </div>
              <div className="row-actions">
                <Link to={'/admin/roster?course=' + c.id}>Assign students</Link>
                <Link className="button secondary" to={'/admin/courses/' + c.id}>
                  Edit course
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}
const blankLesson = {
  title: '',
  content: '',
  transcript: '',
  video_url: '',
  captions_url: '',
  position: 1,
}
function LessonEditor({ moduleId, lessonId, onDone }) {
  const state = useResource(lessonId ? '/admin/lessons/' + lessonId : null),
    [form, setForm] = useState(blankLesson),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    if (state.data) {
      const l = state.data.lesson
      setForm(Object.fromEntries(Object.keys(blankLesson).map((k) => [k, l[k]])))
    }
  }, [state.data])
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api(lessonId ? '/admin/lessons/' + lessonId : '/admin/modules/' + moduleId + '/lessons', {
        method: lessonId ? 'PUT' : 'POST',
        body: form,
      })
      onDone()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (lessonId && !state.data) return <State {...state} retry={state.reload} />
  return (
    <form className="stack editor" onSubmit={save}>
      <h3>{lessonId ? 'Edit lesson' : 'Add lesson'}</h3>
      <label>
        Lesson title
        <input
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
          required
          minLength="2"
          maxLength="160"
        />
      </label>
      <label>
        Position
        <input
          type="number"
          min="1"
          max="500"
          value={form.position}
          onChange={(e) => set('position', Number(e.target.value))}
          required
        />
      </label>
      <label>
        Lesson text (plain text; blank line for a new paragraph)
        <textarea
          rows="8"
          value={form.content}
          onChange={(e) => set('content', e.target.value)}
          required
          minLength="10"
          maxLength="40000"
        />
      </label>
      <label>
        Video URL (optional; HTTPS or /media/file.mp4)
        <input
          value={form.video_url}
          onChange={(e) => set('video_url', e.target.value)}
          maxLength="1000"
        />
      </label>
      <label>
        Captions URL (WebVTT; optional)
        <input
          value={form.captions_url}
          onChange={(e) => set('captions_url', e.target.value)}
          maxLength="1000"
        />
      </label>
      <label>
        Transcript
        <textarea
          rows="4"
          value={form.transcript}
          onChange={(e) => set('transcript', e.target.value)}
          maxLength="40000"
        />
      </label>
      <p className="muted">
        Supply captions and a transcript for instructional video. External caption hosts must permit
        cross-origin access; local /media files are simpler.
      </p>
      <Feedback error={error} />
      <div className="button-row">
        <button disabled={busy}>Save lesson</button>
        <button className="secondary" type="button" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  )
}
const blankQuestion = () => ({
  prompt: '',
  options: [
    { text: '', is_correct: true },
    { text: '', is_correct: false },
  ],
})
function QuizEditor({ moduleId, quiz, onDone }) {
  const state = useResource(quiz ? '/admin/quizzes/' + quiz.id : null),
    [form, setForm] = useState({
      title: 'Module knowledge check',
      pass_percent: 50,
      questions: [blankQuestion()],
    }),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    if (state.data) {
      const q = state.data.quiz
      setForm({
        title: q.title,
        pass_percent: q.pass_percent,
        questions: q.questions.map((x) => ({
          prompt: x.prompt,
          options: x.options.map((o) => ({ text: o.text, is_correct: o.is_correct })),
        })),
      })
    }
  }, [state.data])
  function changeQuestion(i, key, value) {
    setForm((f) => ({
      ...f,
      questions: f.questions.map((q, j) => (j === i ? { ...q, [key]: value } : q)),
    }))
  }
  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/admin/modules/' + moduleId + '/quiz', { method: 'PUT', body: form })
      onDone()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (quiz && !state.data) return <State {...state} retry={state.reload} />
  return (
    <form className="stack editor" onSubmit={save}>
      <h3>{quiz ? 'Edit quiz' : 'Create quiz'}</h3>
      <label>
        Quiz title
        <input
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          required
          minLength="2"
          maxLength="160"
        />
      </label>
      <label>
        Pass percentage
        <input
          type="number"
          min="0"
          max="100"
          value={form.pass_percent}
          onChange={(e) => setForm({ ...form, pass_percent: Number(e.target.value) })}
          required
        />
      </label>
      {form.questions.map((q, i) => (
        <fieldset className="question" key={i}>
          <legend>Question {i + 1}</legend>
          <label>
            Question text
            <textarea
              value={q.prompt}
              onChange={(e) => changeQuestion(i, 'prompt', e.target.value)}
              minLength="3"
              maxLength="2000"
              required
            />
          </label>
          <p className="muted">Select exactly one correct answer.</p>
          {q.options.map((o, j) => (
            <div className="option-editor" key={j}>
              <label className="check-row">
                <input
                  type="radio"
                  name={'correct-' + i}
                  checked={o.is_correct}
                  onChange={() =>
                    changeQuestion(
                      i,
                      'options',
                      q.options.map((p, k) => ({ ...p, is_correct: k === j }))
                    )
                  }
                />
                Correct
                <span className="sr-only">
                  {' '}
                  option {j + 1} for question {i + 1}
                </span>
              </label>
              <label>
                Option {j + 1}
                <input
                  value={o.text}
                  onChange={(e) =>
                    changeQuestion(
                      i,
                      'options',
                      q.options.map((p, k) => (k === j ? { ...p, text: e.target.value } : p))
                    )
                  }
                  maxLength="1000"
                  required
                />
              </label>
              {q.options.length > 2 && (
                <button
                  type="button"
                  className="secondary small"
                  onClick={() =>
                    changeQuestion(
                      i,
                      'options',
                      q.options.filter((_, k) => k !== j)
                    )
                  }
                >
                  Remove option {j + 1}
                </button>
              )}
            </div>
          ))}
          <div className="button-row">
            {q.options.length < 6 && (
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  changeQuestion(i, 'options', [...q.options, { text: '', is_correct: false }])
                }
              >
                Add option
              </button>
            )}
            {form.questions.length > 1 && (
              <button
                type="button"
                className="secondary"
                onClick={() => setForm({ ...form, questions: form.questions.filter((_, j) => i !== j) })}
              >
                Remove question {i + 1}
              </button>
            )}
          </div>
        </fieldset>
      ))}
      {form.questions.length < 30 && (
        <button
          type="button"
          className="secondary"
          onClick={() => setForm({ ...form, questions: [...form.questions, blankQuestion()] })}
        >
          Add question
        </button>
      )}
      <p className="muted">
        Saved attempts preserve their original question and answer snapshots. Students with an old open
        quiz may need to reload after an edit.
      </p>
      <Feedback error={error} />
      <div className="button-row">
        <button disabled={busy}>Save quiz</button>
        <button type="button" className="secondary" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  )
}
function ModuleEditor({ module: m, reload }) {
  const [params, setParams] = useSearchParams()
  const target = params.get('module') === m.id
  async function remove(type, item) {
    if (
      !confirm(
        'Delete “' +
          item.title +
          '”? ' +
          (type === 'modules'
            ? 'Its lessons, progress and test will be removed. '
            : type === 'lessons'
              ? 'Its completion records will be removed. '
              : '') +
          'Previous test results are retained. This cannot be undone.'
      )
    )
      return
    setBusy(true)
    setError('')
    try {
      await api('/admin/campus/content/' + type + '/' + item.id, {
        method: 'DELETE',
        body: { confirmTitle: item.title },
      })
      done()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const [title, setTitle] = useState(m.title),
    [position, setPosition] = useState(m.position),
    [lesson, setLesson] = useState(target ? params.get('lesson') : null),
    [quizOpen, setQuizOpen] = useState(target && params.get('tool') === 'quiz'),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await api('/admin/modules/' + m.id, { method: 'PUT', body: { title, position } })
      reload()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  const done = () => {
    setLesson(null)
    setQuizOpen(false)
    if (target) setParams({ module: m.id }, { replace: true })
    reload()
  }
  return (
    <section className="panel" id={'module-' + m.id}>
      <form className="module-title-form" onSubmit={save}>
        <label>
          Module title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            minLength="2"
            maxLength="160"
          />
        </label>
        <label>
          Order
          <input
            type="number"
            min="1"
            max="500"
            required
            value={position}
            onChange={(e) => setPosition(Number(e.target.value))}
          />
        </label>
        <button className="secondary" disabled={busy}>
          Save module
        </button>
      </form>
      <Feedback error={error} />
      <ul className="admin-lessons">
        {m.lessons.map((l) => (
          <li key={l.id}>
            <span>
              {l.position}. {l.title}
            </span>
            <button
              className="secondary small"
              onClick={() => {
                setLesson(l.id)
                setQuizOpen(false)
              }}
            >
              Edit<span className="sr-only"> {l.title}</span>
            </button>
            <button className="text-button" disabled={busy} onClick={() => remove('lessons', l)}>
              Remove<span className="sr-only"> {l.title}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="button-row">
        <button
          className="secondary"
          onClick={() => {
            setLesson('new')
            setQuizOpen(false)
          }}
        >
          Add lesson
        </button>
        <button
          className="secondary"
          onClick={() => {
            setQuizOpen(true)
            setLesson(null)
          }}
        >
          {m.quiz ? 'Edit quiz' : 'Create quiz'}
        </button>
      </div>
      {lesson && (
        <LessonEditor
          key={lesson}
          moduleId={m.id}
          lessonId={lesson === 'new' ? null : lesson}
          onDone={done}
        />
      )}
      {quizOpen && <QuizEditor moduleId={m.id} quiz={m.quiz} onDone={done} />}
      {(quizOpen || lesson) && (
        <button
          className="text-button"
          onClick={() => {
            setQuizOpen(false)
            setLesson(null)
          }}
        >
          Close editor
        </button>
      )}
      <details className="remove-content">
        <summary>Remove content</summary>
        <div className="button-row">
          {m.quiz && (
            <button className="danger small" disabled={busy} onClick={() => remove('quizzes', m.quiz)}>
              Delete test
            </button>
          )}
          <button className="danger small" disabled={busy} onClick={() => remove('modules', m)}>
            Delete module
          </button>
        </div>
      </details>
    </section>
  )
}
export function CourseEditor() {
  const [params] = useSearchParams()
  const { id } = useParams(),
    state = useResource('/admin/courses/' + id),
    [form, setForm] = useState(blankCourse),
    [module, setModule] = useState({ title: '', position: 1 }),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [confirmTitle, setConfirmTitle] = useState(''),
    navigate = useNavigate()
  useEffect(() => {
    if (state.data) {
      const c = state.data.course
      setForm({ title: c.title, description: c.description, level: c.level, published: c.published })
      setModule({ title: '', position: c.modules.length + 1 })
      const target = params.get('module')
        ? 'module-' + params.get('module')
        : params.get('tool') === 'module'
          ? 'add-module'
          : null
      if (target)
        requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({ block: 'start' }))
    }
  }, [state.data])
  async function action(fn, message) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await fn()
      setMessage(message)
      state.reload()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function remove(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/admin/courses/' + id, { method: 'DELETE', body: { confirmTitle } })
      navigate('/admin/courses')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (!state.data) return <State {...state} retry={state.reload} />
  return (
    <>
      <PageHeading
        eyebrow="Course editor"
        title={state.data.course.title}
        action={<Link to="/admin/courses">All courses</Link>}
      />
      <nav className="row-actions editor-links" aria-label="Course tools">
        <a href="#modules">Course content</a>
        <a href="#add-module">New module</a>
        <Link to={'/admin/roster?course=' + id}>Assign students</Link>
        <Link to={'/admin/attendance?course=' + id}>Take attendance</Link>
        <Link to={'/admin/reports?course=' + id}>Course reports</Link>
      </nav>
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault()
          action(() => api('/admin/courses/' + id, { method: 'PUT', body: form }), 'Course saved.')
        }}
      >
        <CourseFields value={form} set={setForm} />
        <p>
          {state.data.course.assigned_only
            ? 'Only assigned students can open the published content.'
            : 'Students can enrol themselves after publication.'}{' '}
          <Link to={'/admin/roster?course=' + id}>Change course access</Link>
        </p>
        <button disabled={busy}>Save course details</button>
      </form>
      <Feedback error={error} message={message} />
      <h2 id="modules">Modules, lessons and quizzes</h2>
      {state.data.course.modules.map((m) => (
        <ModuleEditor key={m.id} module={m} reload={state.reload} />
      ))}
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault()
          action(
            () => api('/admin/courses/' + id + '/modules', { method: 'POST', body: module }),
            'Module added.'
          )
        }}
      >
        <h2 id="add-module">Add a module</h2>
        <label>
          Module title
          <input
            value={module.title}
            onChange={(e) => setModule({ ...module, title: e.target.value })}
            minLength="2"
            maxLength="160"
            required
          />
        </label>
        <label>
          Position
          <input
            type="number"
            min="1"
            max="500"
            value={module.position}
            onChange={(e) => setModule({ ...module, position: Number(e.target.value) })}
            required
          />
        </label>
        <button disabled={busy}>Add module</button>
      </form>
      <details className="panel danger-zone">
        <summary>Permanently delete this course</summary>
        <p>
          Prefer unpublishing. Deletion permanently removes its modules, lessons, quizzes, enrollments
          and lesson progress. Previous quiz-result snapshots are retained. Restore is only possible from
          your database backup.
        </p>
        <form className="stack" onSubmit={remove}>
          <label>
            Type the exact course title
            <input
              value={confirmTitle}
              onChange={(e) => setConfirmTitle(e.target.value)}
              required
              autoComplete="off"
            />
          </label>
          <button className="danger" disabled={busy || confirmTitle !== state.data.course.title}>
            Permanently delete course
          </button>
        </form>
      </details>
    </>
  )
}
export function Activity() {
  const [offset, setOffset] = useState(0),
    state = useResource('/admin/activity?offset=' + offset)
  return (
    <>
      <PageHeading eyebrow="Accountability" title="Audit history">
        Administrative changes and research imports are recorded here. This is an application activity
        log, not a tamper-proof security archive.
      </PageHeading>
      <State {...state} retry={state.reload} />
      {state.data && (
        <>
          <div className="panel table-wrap" role="region" tabIndex="0" aria-label="Activity records">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Record</th>
                </tr>
              </thead>
              <tbody>
                {state.data.activity.map((r) => (
                  <tr key={r.id}>
                    <td>{formatDate(r.created_at)}</td>
                    <td>{r.actor || 'Account removed'}</td>
                    <td>{r.action}</td>
                    <td>
                      <code>{r.entity_id}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!state.data.activity.length && <p>No activity recorded yet.</p>}
          </div>
          <div className="button-row">
            <button
              className="secondary"
              disabled={!offset}
              onClick={() => setOffset((o) => Math.max(0, o - 50))}
            >
              Previous
            </button>
            <button
              className="secondary"
              disabled={!state.data.hasMore}
              onClick={() => setOffset((o) => o + 50)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </>
  )
}
