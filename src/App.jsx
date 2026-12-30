import Aira from './components/Aira'
import {isAssessmentPath} from '../shared/assessment-policy.mjs'
import { switches } from '../shared/preferences.mjs'
import { useEffect, useRef, lazy, Profiler, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import CollegeHeader from './components/CollegeHeader'
import BrandMark from './components/BrandMark'
import Workspace from './layouts/Workspace'
import { PageHeading, Milestone } from './components/Common'
import { Home, Courses, CourseDetails, About, AuthPage } from './pages/Public'
import { Overview, Module, Lesson, Quiz, Results, Result, Profile } from './pages/Student'
import LearningIndex from './pages/LearningIndex'
import Accessibility from './pages/Accessibility'
import { ContentIndex, CourseEditor, Activity } from './pages/Admin'
import { Research, Comparison } from '@research-pages'
import Diagnostics, { onRender } from '@diagnostics'
import { bootstrap } from './store'
import { DEMO, EDITION } from './config'
import './App.css'
import './reading.css'
import './experience.css'
import './campus.css'
import './brand.css'
import { Ambient, ReadingGuide } from './components/Prism'
const AdminOverview = lazy(() =>
  import('./campus/Dashboard').then((x) => ({ default: x.AdminOverview }))
)
const Students = lazy(() => import('./campus/People').then((x) => ({ default: x.Students })))
const Enrolments = lazy(() => import('./campus/People').then((x) => ({ default: x.Enrolments })))
const Attendance = lazy(() => import('./campus/Attendance').then((x) => ({ default: x.Attendance })))
const MyAttendance = lazy(() => import('./campus/Attendance').then((x) => ({ default: x.MyAttendance })))
const Reports = lazy(() => import('./campus/Reports').then((x) => ({ default: x.Reports })))
const ContentTools = lazy(() => import('./campus/Reports').then((x) => ({ default: x.ContentTools })))
const Studio = lazy(() => import('./studio/Studio'))
const Bundles = lazy(() => import('./research/Bundles'))
function Protected({ role }) {
  const auth = useSelector((s) => s.auth),
    location = useLocation(), dispatch=useDispatch()
  if (auth.status === 'loading')
    return (
      <p className="notice" role="status">
        Checking your session…
      </p>
    )
  if(auth.status==='error')return <div className="notice error" role="alert"><p>Could not verify your session. Your account data is safe. Retry when the server is available.</p><button onClick={()=>dispatch(bootstrap())}>Retry session check</button></div>
  if (!auth.user) return <Navigate to="/login" state={{ returnTo: location.pathname }} replace />
  if (auth.user.role !== role)
    return (
      <div className="panel">
        <PageHeading title="This workspace is restricted" />
        <p>You are signed in as a {auth.user.role}.</p>
        <Link to={'/' + auth.user.role + '/dashboard'}>Open your workspace</Link>
      </div>
    )
  return <Outlet />
}
const gate = (version, title, element) =>
  EDITION >= version || (DEMO && version === 4) ? element : <Milestone title={title} />
function RouteEffects() {
  const location = useLocation(),
    preferences = useSelector((s) => s.accessibility),
    user = useSelector((s) => s.auth.user)
  useEffect(() => {
    document.documentElement.style.fontSize = 16 * preferences.fontScale + 'px'
    document.documentElement.style.setProperty('--line-height', preferences.lineSpacing)
    document.documentElement.style.setProperty('--letter-spacing', preferences.letterSpacing + 'em')
    document.documentElement.classList.toggle('dark-mode', !!preferences.darkMode)
    document.documentElement.classList.toggle('large-type', preferences.fontScale > 1.25)
    document.documentElement.classList.toggle('high-contrast', preferences.highContrast)
    document.documentElement.classList.toggle('reduce-motion', preferences.reducedMotion)
    document.documentElement.classList.toggle('enhanced-focus', preferences.enhancedFocus)
    const root = document.documentElement
    for (const key of switches) root.classList.toggle('pref-' + key, preferences[key])
    for (const key of ['typeface', 'tint', 'accent', 'measure']) root.dataset[key] = preferences[key]
    root.style.setProperty('--word-space', preferences.wordSpacing + 'em')
    if (!user || EDITION < 5)
      try {
        localStorage.setItem('accessLearnAccessibility', JSON.stringify(preferences))
      } catch {}
  }, [preferences, user])
  const lastPath = useRef(location.pathname)
  useEffect(() => {
    const main = document.getElementById('main-content')
    // Keep the skip link first on a fresh page. On in-app navigation focus
    // the main landmark once, without stealing focus if content loads later.
    if (lastPath.current !== location.pathname) {
      main?.focus({ preventScroll: true })
      window.scrollTo({ top: 0, behavior: 'instant' })
      lastPath.current = location.pathname
    }
    const title = () => {
      const heading = main?.querySelector('h1')?.textContent
      document.title = heading ? heading + ' | AccessLearn' : 'AccessLearn'
    }
    title()
    const observer = new MutationObserver(title)
    if (main) observer.observe(main, { subtree: true, childList: true, characterData: true })
    return () => observer.disconnect()
  }, [location.pathname])
  return null
}
function Shell() {
  const auth = useSelector((s) => s.auth),
    announcement = useSelector((s) => s.ui.announcement),
    dispatch = useDispatch()
  const location = useLocation()
  if (['/studio', '/studio/'].includes(location.pathname))
    return (
      <>
        <RouteEffects />
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <main id="main-content" tabIndex="-1" className="studio-shell">
          <Suspense fallback={<p role="status">Opening code studio…</p>}>
            {auth.status === 'loading' ? (
              <p role="status">Checking your session…</p>
            ) : (
              <Studio key={auth.user?.id || 'guest'} user={auth.user} />
            )}
          </Suspense>
        </main>
      </>
    )
  return (
    <>
      <RouteEffects />
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <Ambient />
      <ReadingGuide />
      <CollegeHeader />
      {DEMO && (
        <div className="demo-banner">
          Base Version navigation demo · no real authentication · data resets on reload
        </div>
      )}
      {EDITION === 3 && (
        <div className="demo-banner">
          Real accounts · sample catalogue · saved learning records: To be done
        </div>
      )}
      {auth.status === 'error' && (
        <div className="container notice error" role="alert">
          <p>Cannot connect to the backend: {auth.error}</p>
          <button onClick={() => dispatch(bootstrap())}>Retry connection</button>
        </div>
      )}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
      <main id="main-content" tabIndex="-1" aria-label="Page content" className="container main-content">
        <Profiler id="AccessLearn" onRender={onRender}>
          <Suspense
            fallback={
              <p role="status" className="notice">
                Loading workspace…
              </p>
            }
          >
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/courses" element={<Courses />} />
              <Route path="/courses/:id" element={<CourseDetails />} />
              <Route path="/about" element={<About />} />
              <Route path="/accessibility" element={<Accessibility />} />
              <Route path="/login" element={<AuthPage />} />
              <Route path="/register" element={<AuthPage key="register" register />} />
              <Route element={<Protected role="student" />}>
                <Route path="/student" element={<Workspace role="student" />}>
                  <Route index element={<Navigate to="dashboard" replace />} />
                  <Route path="dashboard" element={gate(4, 'Student dashboard', <Overview />)} />
                  <Route path="courses" element={gate(4, 'My courses', <Overview onlyCourses />)} />
                  <Route path="courses/:id" element={gate(4, 'Course', <CourseDetails student />)} />
                  <Route path="lessons" element={gate(4, 'Lessons', <LearningIndex />)} />
                  <Route path="quizzes" element={gate(4, 'Quizzes', <LearningIndex quizzes />)} />
                  <Route path="modules/:id" element={gate(4, 'Module', <Module />)} />
                  <Route path="lessons/:id" element={gate(4, 'Lesson', <Lesson />)} />
                  <Route path="quizzes/:id" element={gate(4, 'Quiz', <Quiz />)} />
                  <Route path="results" element={gate(4, 'Results', <Results />)} />
                  <Route path="results/:id" element={gate(4, 'Result', <Result />)} />
                  <Route path="attendance" element={<MyAttendance />} />
                  <Route path="progress" element={gate(4, 'Progress', <Overview onlyProgress />)} />
                  <Route path="profile" element={<Profile />} />
                  <Route path="accessibility" element={<Accessibility />} />
                </Route>
              </Route>
              <Route element={<Protected role="admin" />}>
                <Route path="/admin" element={<Workspace role="admin" />}>
                  <Route index element={<Navigate to="dashboard" replace />} />
                  <Route path="dashboard" element={<AdminOverview />} />
                  <Route path="attendance" element={<Attendance />} />
                  <Route path="roster" element={<Enrolments />} />
                  <Route path="reports" element={<Reports />} />
                  <Route path="students" element={gate(6, 'Students', <Students />)} />
                  <Route path="courses" element={gate(6, 'Course management', <ContentIndex />)} />
                  <Route path="courses/:id" element={gate(6, 'Course editor', <CourseEditor />)} />
                  <Route
                    path="modules"
                    element={gate(6, 'Modules', <ContentTools section="Modules" />)}
                  />
                  <Route
                    path="lessons"
                    element={gate(6, 'Lessons', <ContentTools section="Lessons" />)}
                  />
                  <Route
                    path="quizzes"
                    element={gate(6, 'Quizzes', <ContentTools section="Quizzes" />)}
                  />
                  <Route
                    path="accessibility"
                    element={gate(7, 'Accessibility audits', <Research accessibility />)}
                  />
                  <Route path="performance" element={gate(7, 'Performance research', <Research />)} />
                  <Route path="audits" element={gate(6, 'Audit history', <Activity />)} />
                  <Route path="research" element={gate(8, 'Research bundles', <Bundles />)} />
                  <Route path="comparison" element={gate(8, 'Research comparison', <Comparison />)} />
                  <Route path="profile" element={<Profile />} />
                </Route>
              </Route>
              <Route
                path="*"
                element={
                  <div className="panel">
                    <PageHeading title="Page not found" />
                    <p>This address does not match a page in AccessLearn.</p>
                    <Link to="/">Return home</Link>
                  </div>
                }
              />
            </Routes>
          </Suspense>
        </Profiler>
      </main>

      {EDITION >= 7 && <Diagnostics />}
      <footer className="footer container">
        <div>
          <strong className="footer-brand">
            <BrandMark />
            <span className="accesslearn-brand-text">AccessLearn</span>
          </strong>
          <span>Accessible e-learning · Project 681</span>
        </div>
        <div>
          <Link to="/accessibility">Accessibility statement</Link>
        </div>
      </footer>
    </>
  )
}
function AssistantHost(){
 const auth=useSelector(s=>s.auth)
 const {pathname}=useLocation()
 // Unmount instead of hiding a still-listening assistant.
 if(isAssessmentPath(pathname))return null
 return EDITION>=4?<Aira key={auth.user?.id||'guest'} user={auth.user}/>:null
}
export default function App() {
  const dispatch = useDispatch()
  useEffect(() => {
    dispatch(bootstrap())
    if(DEMO)return
    // Restore/check session after a browser history restore or reconnect, without
    // invoking the server on every render or clearing a valid Redux session.
    const restore=e=>{if(e.type==='online'||e.persisted)dispatch(bootstrap())}
    const visible=()=>{if(document.visibilityState==='visible')dispatch(bootstrap())}
    window.addEventListener('pageshow',restore)
    window.addEventListener('online',restore)
    document.addEventListener('visibilitychange',visible)
    return()=>{window.removeEventListener('pageshow',restore);window.removeEventListener('online',restore);document.removeEventListener('visibilitychange',visible)}
  }, [dispatch])
  return (
    <BrowserRouter>
      <Shell />
      <AssistantHost />
    </BrowserRouter>
  )
}

