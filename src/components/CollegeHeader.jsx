import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { college } from '../config'
import { signOut } from '../store'
import {useAiraValue} from './aira-controls'

export default function CollegeHeader() {
  const user = useSelector((s) => s.auth.user),
    location = useLocation(),
    navigate = useNavigate()
  const [open, setOpen] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    button = useRef(null)
  useAiraValue('main.menu',open,setOpen,'Navigation menu')
  const role = user?.role === 'admin' ? 'admin' : 'student'
  const social = Object.entries(college.social).filter(([, url]) => url)
  useEffect(() => {
    setOpen(false)
  }, [location.pathname])
  async function logout() {
    setBusy(true)
    setError('')
    try {
      await signOut()
      navigate('/login')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  function escape(e) {
    if (e.key === 'Escape' && open) {
      setOpen(false)
      button.current.focus()
    }
  }
  return (
    <>
      <div className="college-topbar">
        <div className="container topbar-inner">
          <div className="contact-info">
            <span className="wordmark">
              <svg
                aria-hidden="true"
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              >
                <path d="M12 6Q7 2 2 4v14q6-2 10 2 4-4 10-2V4q-5-2-10 2v14" />
              </svg>
              AccessLearn
            </span>
            {college.email && <a href={'mailto:' + college.email}>{college.email}</a>}
            {college.phone && <a href={'tel:' + college.phone.replace(/\s/g, '')}>{college.phone}</a>}
          </div>
          <div className="social">
            {social.length > 0 && (
              <>
                <span>Follow us</span>
                {social.map(([label, url]) => (
                  <a key={label} href={url} target="_blank" rel="noreferrer">
                    {label}
                  </a>
                ))}
              </>
            )}
            <Link to="/about">About the project</Link>
          </div>
        </div>
      </div>
      <header
        className={
          'college-header' + (/^\/(student|admin)\//.test(location.pathname) ? ' workspace-header' : '')
        }
        onKeyDown={escape}
      >
        <div className="container header-inner">
          <Link className="college-logo-link" to="/" aria-label={college.name + ' – AccessLearn home'}>
            <img
              fetchPriority="high"
              src={college.logo}
              alt={college.logoAlt}
              className="college-logo"
              width="772"
              height="196"
            />
          </Link>
          <button
            ref={button}
            className="menu-toggle"
            aria-expanded={open}
            aria-controls="main-navigation"
            onClick={() => setOpen((v) => !v)}
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              aria-hidden="true"
              stroke="currentColor"
              strokeWidth="2"
              fill="none"
              strokeLinecap="round"
            >
              <path d={open ? 'M5 5l14 14M19 5 5 19' : 'M3 5h18M3 12h18M3 19h18'} />
            </svg>
            {open ? 'Close' : 'Menu'}
          </button>
          <nav
            id="main-navigation"
            className={'main-navigation ' + (open ? 'open' : '')}
            aria-label="Main navigation"
            onClick={(e) => {
              if (open && e.target.closest('a')) {
                setOpen(false)
                if (e.target.closest('a').pathname === location.pathname) button.current.focus()
              }
            }}
          >
            <NavLink to="/" end>
              Home
            </NavLink>
            <NavLink to="/courses">Courses</NavLink>
            <NavLink to={'/' + role + '/lessons'}>Lessons</NavLink>
            <NavLink to={'/' + role + '/quizzes'}>Quizzes</NavLink>
            <NavLink to="/studio" reloadDocument>
              Code studio
            </NavLink>
            <NavLink to="/accessibility">Accessibility</NavLink>
            {user ? (
              <>
                <NavLink className="button small" to={'/' + user.role + '/dashboard'}>
                  My workspace
                </NavLink>
                <button className="text-button" onClick={logout} disabled={busy}>
                  Sign out
                </button>
              </>
            ) : (
              <NavLink to="/login" className="button small">
                Sign in
              </NavLink>
            )}
          </nav>
        </div>
      </header>
      {error && (
        <p role="alert" className="container notice error">
          {error}
        </p>
      )}
    </>
  )
}
