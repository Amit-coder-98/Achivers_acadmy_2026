import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  CreditCard,
  FileClock,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Brand, Modal, HelpContent } from '../components/ui'
import PageBoundary from '../components/PageBoundary'
import { useAcademy } from '../store/AcademyContext'
import { errorMessage } from '../services/api'
import { useToast } from '../components/ui'
import { formatDate } from '../utils/format'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
  count?: string
}
const studentNav: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/practice', label: 'Subjects', icon: BookOpen },
  { to: '/mock-tests', label: 'Mock tests', icon: FileText },
  { to: '/performance', label: 'Performance', icon: BarChart3 },
  { to: '/history', label: 'History', icon: FileClock },
]
const adminNav: NavItem[] = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/students', label: 'Students', icon: Users },
  { to: '/admin/subscriptions', label: 'Subscriptions', icon: CreditCard },
  { to: '/admin/payments', label: 'Payments', icon: CreditCard },
  { to: '/admin/questions', label: 'Question bank', icon: BookOpen },
  { to: '/admin/tests', label: 'Tests', icon: FileText },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { to: '/admin/audit', label: 'Activity log', icon: FileClock },
]

export default function PortalLayout({ admin = false }: { admin?: boolean }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, student, admin: teacherData, logout, refresh, loading, error } = useAcademy()
  const name = user?.name || ''
  const toast = useToast()
  const navigationRef = useRef<HTMLElement>(null)
  const [help, setHelp] = useState(false)
  const [notifications, setNotifications] = useState(false)
  const [search, setSearch] = useState('')
  const [profileOpen, setProfileOpen] = useState(false)
  useEffect(() => {
    setProfileOpen(false)
    setNotifications(false)
    window.scrollTo(0, 0)
    navigationRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({
      block: 'nearest',
      inline: 'nearest',
    })
  }, [location.pathname])
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileOpen(false)
        setNotifications(false)
      }
    }
    const dismiss = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        !event.target.closest('.profile-wrap, .notification-wrap')
      ) {
        setProfileOpen(false)
        setNotifications(false)
      }
    }
    document.addEventListener('keydown', close)
    document.addEventListener('pointerdown', dismiss)
    return () => {
      document.removeEventListener('keydown', close)
      document.removeEventListener('pointerdown', dismiss)
    }
  }, [])
  const nav = admin
    ? adminNav
    : studentNav.map((item) =>
        item.to === '/mock-tests'
          ? {
              ...item,
              count: String(student?.tests.filter((test) => test.type === 'mock').length || 0),
            }
          : item,
      )
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
  return (
    <div className={`portal-shell top-navigation ${admin ? 'teacher-portal' : 'student-portal'}`}>
      <div className="portal-main">
        <header className="portal-header">
          <div className="portal-header-inner">
            <div className="portal-masthead">
              <Link to={admin ? '/admin' : '/'} aria-label="Achivers Academy home">
                <Brand />
              </Link>
              <span className="portal-workspace-label">
                {admin ? 'Teacher workspace' : 'Student workspace'}
              </span>
            </div>
            <div className="topbar-actions">
              <button
                className="button button-outline portal-refresh"
                aria-label="Refresh academy records"
                aria-busy={loading}
                disabled={loading}
                onClick={() =>
                  void refresh()
                    .then(() => toast('Academy records updated.'))
                    .catch((failure) => toast(errorMessage(failure)))
                }
              >
                <RefreshCw size={17} className={loading ? 'refresh-spinning' : ''} />
                <span className="portal-refresh-label">{loading ? 'Refreshing…' : 'Refresh'}</span>
              </button>
              <span className="topbar-date">
                <CalendarDays size={16} />
                {formatDate(Date.now())}
              </span>
              <div className="notification-wrap">
                <button
                  className={`icon-button notification-button ${notifications ? 'is-open' : ''}`}
                  aria-label="Notifications"
                  aria-controls="workspace-updates"
                  aria-expanded={notifications}
                  onClick={() => {
                    setNotifications(!notifications)
                    setProfileOpen(false)
                  }}
                >
                  <Bell size={20} />
                </button>
                {notifications && (
                  <div id="workspace-updates" className="dropdown notification-dropdown">
                    <h3>Workspace updates</h3>
                    <div>
                      <span className="notification-symbol">
                        <BookOpen size={18} />
                      </span>
                      <p>
                        <strong>{admin ? 'Student enrollment' : 'Practice library'}</strong>
                        <small>
                          {admin
                            ? `${teacherData?.students.length || 0} student accounts in your academy.`
                            : `${student?.tests.length || 0} practice and mock tests available.`}
                        </small>
                      </p>
                    </div>
                    <div>
                      <span className="notification-symbol tone-green">
                        <ShieldCheck size={18} />
                      </span>
                      <p>
                        <strong>
                          {admin
                            ? 'Question review'
                            : `Your access is ${student?.subscription.status.toLowerCase()}`}
                        </strong>
                        <small>
                          {admin
                            ? `${teacherData?.questions.filter((question) => !question.archived && !question.reviewed).length || 0} questions await review.`
                            : student?.subscription.expires
                              ? `Valid until ${formatDate(student.subscription.expires)}.`
                              : 'Contact your teacher to renew your access.'}
                        </small>
                      </p>
                    </div>
                  </div>
                )}
              </div>
              <span className="topbar-divider" />
              <div className="profile-wrap">
                <button
                  className="profile-button"
                  aria-label="Open account menu"
                  aria-controls="account-dropdown"
                  onClick={() => {
                    setProfileOpen(!profileOpen)
                    setNotifications(false)
                  }}
                  aria-expanded={profileOpen}
                >
                  <span className={`avatar ${admin ? 'tone-amber' : 'tone-purple'}`}>
                    {initials}
                  </span>
                  <span className="profile-label">
                    <strong>{name}</strong>
                    <small>{admin ? 'Teacher' : 'Student'}</small>
                  </span>
                  <ChevronDown size={15} />
                </button>
                {profileOpen && (
                  <div id="account-dropdown" className="dropdown profile-dropdown">
                    <Link to={admin ? '/admin/settings' : '/profile'}>
                      <Settings size={16} /> Account settings
                    </Link>
                    <Link to="/welcome">
                      <GraduationCap size={17} /> Academy home
                    </Link>
                    <button
                      onClick={() =>
                        void logout()
                          .then(() => navigate('/login'))
                          .catch((failure) => toast(errorMessage(failure)))
                      }
                    >
                      <LogOut size={16} /> Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="portal-navigation-band">
            <nav className="portal-navigation" aria-label="Main navigation" ref={navigationRef}>
              {nav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  aria-label={item.label}
                  aria-description={item.count ? `${item.count} available tests` : undefined}
                  className={({ isActive }) => `portal-nav-link ${isActive ? 'active' : ''}`}
                >
                  <item.icon size={17} strokeWidth={1.8} aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.count && <span className="portal-nav-count">{item.count}</span>}
                </NavLink>
              ))}
              <NavLink
                to={admin ? '/admin/settings' : '/profile'}
                className={({ isActive }) =>
                  `portal-nav-link portal-nav-utility ${isActive ? 'active' : ''}`
                }
              >
                <Settings size={17} strokeWidth={1.8} aria-hidden="true" />
                <span>Settings</span>
              </NavLink>
              <button className="portal-nav-link" onClick={() => setHelp(true)}>
                <CircleHelp size={17} strokeWidth={1.8} aria-hidden="true" />
                <span>Help & Support</span>
              </button>
            </nav>
          </div>
        </header>
        <main id="main-content" className="page-content">
          {error && (
            <div className="notice notice-amber" role="alert">
              <p>{error} Refresh to retrieve the latest records.</p>
            </div>
          )}
          <PageBoundary key={location.pathname}>
            <Outlet context={{ search, setSearch }} />
          </PageBoundary>
        </main>
        <footer className="portal-footer">
          <span>© 2026 Achivers Academy</span>
          <div>
            <Link to="/privacy">Privacy</Link>
            <span>·</span>
            <Link to="/terms">Terms</Link>
          </div>
        </footer>
      </div>
      {help && (
        <Modal title="We’re here to help." onClose={() => setHelp(false)}>
          <HelpContent />
        </Modal>
      )}
    </div>
  )
}

export function SearchBox({
  value,
  onChange,
  placeholder = 'Search…',
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
}) {
  return (
    <div className="search-box">
      <Search size={17} />
      <input
        aria-label={placeholder.replace('…', '')}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
      {value && (
        <button aria-label="Clear search" onClick={() => onChange('')}>
          <X size={15} />
        </button>
      )}
    </div>
  )
}
