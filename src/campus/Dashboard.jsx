import { Link } from 'react-router-dom'
import {
  BookPlus,
  UserPlus,
  CalendarCheck,
  ArrowUpRight,
  BookOpen,
  Users,
  ChartNoAxesCombined,
  ListChecks,
  UserCheck,
  PackageOpen,
  Code2,
  GraduationCap,
} from 'lucide-react'
import { PageHeading, State } from '../components/Common'
import { useResource } from '../hooks/useResource'
import { root } from './Common'
import { Prism } from '../components/Prism'

export function AdminOverview() {
  const info = useResource('/admin/overview'),
    details = useResource(root + '/summary')
  const d = details.data,
    s = info.data
  const links = [
    ['courses?new=1', BookPlus, 'Create course', 'Build a course outline'],
    ['students?new=1', UserPlus, 'Add student', 'Create a new login'],
    ['roster', UserCheck, 'Assign courses', 'Manage class lists'],
    ['attendance', CalendarCheck, 'Take attendance', 'Generate a register'],
    ['quizzes', ListChecks, 'Design a test', 'Questions and pass marks'],
    ['reports', ChartNoAxesCombined, 'View reports', 'Attendance and results'],
    ['research', PackageOpen, 'Open research bundles', 'Download the evidence'],
    ['/studio', Code2, 'Open code studio', 'Run a web project'],
  ]
  return (
    <>
      <section className="admin-hero">
        <div>
          <p className="eyebrow">
            <GraduationCap size={19} /> Administration
          </p>
          <h1 tabIndex="-1" id="page-title">
            Learning at a glance
          </h1>
          <p>
            {d?.missing
              ? d.missing + ' attendance entries are waiting for a mark.'
              : 'Manage your courses, learners and classes in one place.'}
          </p>
          <div className="button-row">
            <Link className="button" to="/admin/attendance">
              <CalendarCheck size={17} />
              Open register
            </Link>
            <Link to="/admin/courses">
              Manage courses <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
        <Prism />
      </section>
      <State {...info} retry={info.reload} />
      <State {...details} retry={details.reload} />
      {s && d && (
        <div className="campus-metrics">
          {[
            [Users, s.students, 'Student accounts', d.active + ' active', 'students'],
            [BookOpen, s.courses, 'Courses', d.published + ' published', 'courses'],
            [CalendarCheck, d.sessions, 'Classes recorded', d.enrollments + ' enrolments', 'attendance'],
            [ListChecks, s.attempts, 'Test attempts', d.passes + ' passed', 'reports?view=tests'],
          ].map(([Icon, n, title, caption, to]) => (
            <Link className="stat" key={to} to={'/admin/' + to}>
              <div>
                <Icon size={20} />
                <strong>{n}</strong>
              </div>
              <span>{title}</span>
              <small>{caption}</small>
            </Link>
          ))}
        </div>
      )}
      <div className="between">
        <h2>Quick actions</h2>
      </div>
      <div className="launch-grid">
        {links.map(([path, Icon, title, blurb]) => (
          <Link
            key={path}
            to={path.startsWith('/') ? path : '/admin/' + path}
            reloadDocument={path === '/studio'}
          >
            <div>
              <span>
                <Icon size={21} />
              </span>
              <ArrowUpRight size={16} />
            </div>
            <strong>{title}</strong>
            <small>{blurb}</small>
          </Link>
        ))}
      </div>
      {d && (
        <section className="panel course-chart">
          <div className="between">
            <h2>Enrolment by course</h2>
            <Link to="/admin/roster">Edit class lists</Link>
          </div>
          {!d.courses.length && <p>Create a course to begin.</p>}
          {d.courses.map((c) => (
            <div className="chart-line" key={c.id}>
              <div className="between">
                <Link to={'/admin/courses/' + c.id}>{c.title}</Link>
                <span>
                  {c.size} enrolled · {c.lessons} lessons · {c.tests} tests
                </span>
              </div>
              <div aria-hidden="true">
                <i style={{ width: (c.size / Math.max(1, d.courses[0].size)) * 100 + '%' }} />
              </div>
            </div>
          ))}
        </section>
      )}
    </>
  )
}
