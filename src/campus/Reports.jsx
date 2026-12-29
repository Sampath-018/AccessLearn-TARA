import { useSearchParams, Link } from 'react-router-dom'
import { useState } from 'react'
import { ChartNoAxesCombined, ClipboardList, Printer, FileCheck2 } from 'lucide-react'
import { PageHeading, State } from '../components/Common'
import { useResource } from '../hooks/useResource'
import { statuses, byStudent, rateText } from '../../shared/attendance.mjs'
import { root, Export, Person, Table, CourseChoice } from './Common'
import { AttendanceStats, rule } from './Attendance'
export function Reports() {
  const [params, setParams] = useSearchParams()
  const filters = new URLSearchParams(
    [...params].filter(([k, v]) => v && ['course', 'student', 'from', 'to'].includes(k))
  )
  const tab = params.get('view') || 'summary'
  const courses = useResource('/admin/courses'),
    people = useResource('/admin/students')
  const results = useResource(root + '/reports?' + filters)
  const update = (key, val) => {
    const p = new URLSearchParams(params)
    if (val) p.set(key, val)
    else p.delete(key)
    setParams(p, { replace: true })
  }
  const { attendance = [], attempts = [] } = results.data || {}
  const summary = byStudent(attendance)
  const tabs = [
    ['summary', 'Summary', ChartNoAxesCombined],
    ['details', 'Class records', ClipboardList],
    ['tests', 'Test results', FileCheck2],
  ]
  return (
    <div className="report-page">
      <PageHeading
        eyebrow="Administration"
        title="Reports"
        action={
          <button className="secondary no-print" onClick={() => window.print()} disabled={!results.data}>
            <Printer size={16} />
            Print or save PDF
          </button>
        }
      >
        Filter attendance and test results by course, learner and date. Class dates follow the register.
        Test dates use UTC.
      </PageHeading>
      <State {...courses} retry={courses.reload} />
      <State {...people} retry={people.reload} />
      <section className="panel filter-panel no-print">
        <div className="form-row">
          <label>
            Course
            <select
              value={params.get('course') || ''}
              onChange={(e) => update('course', e.target.value)}
            >
              <option value="">All courses</option>
              {courses.data?.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Student
            <select
              value={params.get('student') || ''}
              onChange={(e) => update('student', e.target.value)}
            >
              <option value="">All students</option>
              {people.data?.students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.email}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="form-row">
          <label>
            From
            <input
              type="date"
              value={params.get('from') || ''}
              onChange={(e) => update('from', e.target.value)}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={params.get('to') || ''}
              onChange={(e) => update('to', e.target.value)}
            />
          </label>
          <button className="text-button" onClick={() => setParams({ view: tab })}>
            Clear filters
          </button>
        </div>
      </section>
      <p className="print-only">
        {courses.data?.courses.find((c) => c.id === params.get('course'))?.title || 'All courses'} ·{' '}
        {people.data?.students.find((s) => s.id === params.get('student'))?.name || 'All students'} ·{' '}
        {params.get('from') || 'Beginning'} – {params.get('to') || 'Latest'}
      </p>
      <div className="segmented no-print" role="group" aria-label="Report type">
        {tabs.map(([id, label, Icon]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => update('view', id)}>
            <Icon size={17} />
            {label}
          </button>
        ))}
      </div>
      <State {...results} retry={results.reload} />
      {results.data && (
        <div className="panel report-sheet">
          {tab === 'tests' ? (
            <>
              <div className="between">
                <h2>Test results</h2>
                <Export
                  name="test-results"
                  labels={[
                    'Student',
                    'Email',
                    'Course',
                    'Test',
                    'Submitted UTC',
                    'Correct',
                    'Total',
                    'Score (%)',
                    'Outcome',
                  ]}
                  rows={attempts.map((a) => [
                    a.name,
                    a.email,
                    a.course || 'Archived',
                    a.quiz_title,
                    a.created_at,
                    a.score,
                    a.total,
                    a.percentage,
                    a.passed ? 'Passed' : 'Failed',
                  ])}
                >
                  Results CSV
                </Export>
              </div>
              <p role="status">
                {attempts.length} attempts · {attempts.filter((a) => a.passed).length} passed ·{' '}
                {attempts.length
                  ? Math.round(
                      attempts.reduce((n, a) => n + Number(a.percentage), 0) / attempts.length
                    ) + '%'
                  : '—'}{' '}
                average across attempts
              </p>
              {attempts.map((a) => (
                <article className="student-line" key={a.id}>
                  <div className="between">
                    <Person person={a} />
                    <span className={'state-chip ' + (a.passed ? 'present' : 'absent')}>
                      {a.score}/{a.total} · {Number(a.percentage)}% · {a.passed ? 'Passed' : 'Failed'}
                    </span>
                  </div>
                  <p>
                    {a.course || 'Archived course'} · {a.quiz_title} ·{' '}
                    {a.created_at.slice(0, 16).replace('T', ' ')} UTC
                  </p>
                  <details>
                    <summary>Review answers</summary>
                    <ol>
                      {a.answers.map((answer, i) => (
                        <li key={i}>
                          <strong>{answer.question}</strong>
                          <p>Selected — {answer.selected}</p>
                          <p>{answer.isCorrect ? 'Correct' : 'Correct answer — ' + answer.correct}</p>
                        </li>
                      ))}
                    </ol>
                  </details>
                </article>
              ))}
              {!attempts.length && <p>No test submissions match this selection.</p>}
            </>
          ) : (
            <>
              <div className="between">
                <h2>{tab === 'summary' ? 'Attendance by student' : 'Class records'}</h2>
                {tab === 'summary' ? (
                  <Export
                    name="attendance-summary"
                    labels={[
                      'Student',
                      'Email',
                      'Course',
                      'From',
                      'To',
                      'Present',
                      'Late',
                      'Absent',
                      'Excused',
                      'Unmarked',
                      'Counted sessions',
                      'Attendance (%)',
                    ]}
                    rows={summary.map((s) => [
                      s.name,
                      s.email,
                      courses.data?.courses.find((c) => c.id === params.get('course'))?.title ||
                        'All courses',
                      params.get('from'),
                      params.get('to'),
                      s.present,
                      s.late,
                      s.absent,
                      s.excused,
                      s.unmarked,
                      s.counted,
                      s.rate,
                    ])}
                  >
                    Summary CSV
                  </Export>
                ) : (
                  <Export
                    name="attendance-records"
                    labels={['Student', 'Email', 'Course', 'Date', 'Class', 'Status', 'Note']}
                    rows={attendance.map((e) => [
                      e.name,
                      e.email,
                      e.course,
                      e.day,
                      e.title,
                      statuses[e.status],
                      e.note,
                    ])}
                  >
                    Attendance CSV
                  </Export>
                )}
              </div>
              <AttendanceStats entries={attendance} />
              <p className="muted">{rule}</p>
              {!attendance.length ? (
                <p>No attendance records match this selection.</p>
              ) : tab === 'summary' ? (
                <Table
                  label="Attendance by student"
                  columns={['Student', 'Attended', 'Absent', 'Excused', 'Unmarked', 'Rate']}
                >
                  {summary.map((s) => (
                    <tr key={s.student_id}>
                      <td>
                        <Person person={s} />
                      </td>
                      <td>
                        {s.attended}/{s.counted}
                      </td>
                      <td>{s.absent}</td>
                      <td>{s.excused}</td>
                      <td>{s.unmarked}</td>
                      <td>
                        <strong>{rateText(s.rate)}</strong>
                      </td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <Table
                  label="Marked classes"
                  columns={['Student', 'Course and class', 'Status', 'Note']}
                >
                  {attendance.map((e) => (
                    <tr key={e.id + e.student_id}>
                      <td>
                        <Person person={e} />
                      </td>
                      <td>
                        {e.course}
                        <small className="block">
                          {e.day} · {e.title}
                        </small>
                      </td>
                      <td>
                        <span className={'state-chip ' + e.status}>{statuses[e.status]}</span>
                      </td>
                      <td>{e.note || '—'}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
function Builder({ course, section }) {
  const state = useResource('/admin/courses/' + course.id)
  const isQuiz = section === 'Quizzes',
    isLesson = section === 'Lessons'
  const base = '/admin/courses/' + course.id
  return (
    <>
      <div className="between">
        <Link className="button secondary" to={base}>
          Edit course details
        </Link>
        <Link className="button" to={base + '?tool=module'}>
          Add module
        </Link>
      </div>
      <State {...state} retry={state.reload} />
      {state.data && (
        <div className="panel rows">
          {!state.data.course.modules.length && (
            <p>Start with a module. Each module can contain lessons and one test.</p>
          )}
          {state.data.course.modules.map((m) => (
            <article className="student-line" key={m.id}>
              <p className="eyebrow">Module {m.position}</p>
              <h2>{m.title}</h2>
              {isQuiz && (
                <p>
                  {m.quiz ? m.quiz.title + ' · Pass mark ' + m.quiz.pass_percent + '%' : 'No test yet'}
                </p>
              )}
              {!isQuiz && (
                <ol>
                  {m.lessons.map((l) => (
                    <li key={l.id}>
                      <Link to={base + '?module=' + m.id + '&lesson=' + l.id}>{l.title}</Link>
                    </li>
                  ))}
                </ol>
              )}
              <div className="row-actions">
                {!isQuiz && (
                  <Link className="button secondary small" to={base + '?module=' + m.id + '&lesson=new'}>
                    Add lesson
                  </Link>
                )}
                {!isLesson && (
                  <Link className="button secondary small" to={base + '?module=' + m.id + '&tool=quiz'}>
                    {m.quiz ? 'Edit test' : 'Create test'}
                  </Link>
                )}
                <Link to={base + '?module=' + m.id}>Manage module</Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}
export function ContentTools({ section }) {
  return (
    <>
      <PageHeading
        eyebrow="Course content"
        title={section === 'Quizzes' ? 'Tests and quizzes' : section}
        action={
          section === 'Quizzes' ? (
            <Link className="button secondary" to="/admin/reports?view=tests">
              View test results
            </Link>
          ) : null
        }
      >
        {section === 'Quizzes'
          ? 'Set the pass mark, write up to 30 multiple-choice questions and choose the correct answers.'
          : 'Select a course and work directly on its modules or lessons.'}
      </PageHeading>
      <CourseChoice>{(course) => <Builder section={section} course={course} />}</CourseChoice>
    </>
  )
}
