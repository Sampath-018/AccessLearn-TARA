import {
  ChevronDown,
  CalendarCheck,
  ChartColumn,
  UserCheck,
  LayoutDashboard,
  Users,
  BookOpen,
  NotebookTabs,
  Files,
  ListChecks,
  Accessibility,
  ChartNoAxesCombined,
  History,
  GitCompare,
  UserRound,
  PackageOpen,
  Medal,
  ChartPie,
  SlidersHorizontal,
} from 'lucide-react'
const icons = {
  attendance: CalendarCheck,
  roster: UserCheck,
  reports: ChartColumn,
  dashboard: LayoutDashboard,
  students: Users,
  courses: BookOpen,
  modules: NotebookTabs,
  lessons: Files,
  quizzes: ListChecks,
  accessibility: Accessibility,
  performance: ChartNoAxesCombined,
  audits: History,
  comparison: GitCompare,
  profile: UserRound,
  research: PackageOpen,
  results: Medal,
  progress: ChartPie,
}
import { useState, useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useSelector } from 'react-redux'
import {useAiraValue} from '../components/aira-controls'
const student = [
  ['dashboard', 'Overview'],
  ['courses', 'My courses'],
  ['lessons', 'Lessons'],
  ['quizzes', 'Quizzes'],
  ['results', 'Results'],
  ['progress', 'Progress'],
  ['attendance', 'My attendance'],
  ['profile', 'Profile'],
  ['accessibility', 'My preferences'],
]
const admin = [
  ['dashboard', 'Overview'],
  ['students', 'Students'],
  ['roster', 'Enrolments'],
  ['attendance', 'Attendance'],
  ['reports', 'Reports'],
  ['courses', 'Courses'],
  ['modules', 'Modules'],
  ['lessons', 'Lessons'],
  ['quizzes', 'Tests and quizzes'],
  ['research', 'Research bundles'],
  ['accessibility', 'Accessibility audits'],
  ['performance', 'Performance'],
  ['audits', 'Audit history'],
  ['comparison', 'Research comparison'],
  ['profile', 'My profile'],
]
export default function Workspace({ role }) {
  const { pathname } = useLocation()
  const [expanded, setExpanded] = useState(false)
  useAiraValue('workspace.menu',expanded,setExpanded,'Workspace menu')
  const sections = role === 'admin' ? admin : student
  const current = sections.find(([path]) => pathname.split('/')[2] === path)?.[1] || 'Overview'
  useEffect(() => {
    setExpanded(false)
  }, [pathname])
  const user = useSelector((s) => s.auth.user)
  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="workspace-label">
          <span className="eyebrow">{role === 'admin' ? 'Administration' : 'Learning workspace'}</span>
          <strong>{user?.name}</strong>
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="workspace-pages"
          className="workspace-menu secondary"
          onClick={() => setExpanded((v) => !v)}
        >
          <span>{current}</span>
          <span>
            {expanded ? 'Close' : 'Menu'} <ChevronDown size={17} aria-hidden="true" />
          </span>
        </button>
        <nav id="workspace-pages" aria-label={role + ' navigation'}>
          {sections.map(([path, label]) => {
            const Icon = role === 'student' && path === 'accessibility' ? SlidersHorizontal : icons[path]
            return (
              <NavLink key={path} to={'/' + role + '/' + path}>
                <Icon size={17} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            )
          })}
        </nav>
      </aside>
      <div className="workspace-content">
        <Outlet />
      </div>
    </div>
  )
}
