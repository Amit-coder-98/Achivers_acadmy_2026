import { lazy, Suspense, useEffect } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { EmptyState, ToastProvider } from './components/ui'
import PortalLayout from './layouts/PortalLayout'
import PageBoundary from './components/PageBoundary'
import { AcademyProvider, useAcademy } from './store/AcademyContext'
import type { ReactNode } from 'react'

const Dashboard = lazy(() => import('./pages/student/Dashboard'))
const Practice = lazy(() => import('./pages/student/Practice'))
const Instructions = lazy(() =>
  import('./pages/student/Practice').then((module) => ({ default: module.TestInstructions })),
)
const Exam = lazy(() => import('./pages/student/Exam'))
const Results = lazy(() => import('./pages/student/Results'))
const Performance = lazy(() => import('./pages/student/Performance'))
const History = lazy(() =>
  import('./pages/student/Performance').then((module) => ({ default: module.AttemptHistory })),
)
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'))
const Students = lazy(() => import('./pages/admin/Students'))
const Payments = lazy(() =>
  import('./pages/admin/Management').then((module) => ({ default: module.Payments })),
)
const Questions = lazy(() =>
  import('./pages/admin/Management').then((module) => ({ default: module.QuestionBank })),
)
const TestManagement = lazy(() =>
  import('./pages/admin/Management').then((module) => ({ default: module.TestManagement })),
)
const Reports = lazy(() =>
  import('./pages/admin/Management').then((module) => ({ default: module.Reports })),
)
const Login = lazy(() =>
  import('./pages/auth/Account').then((module) => ({ default: module.Login })),
)
const Welcome = lazy(() =>
  import('./pages/auth/Account').then((module) => ({ default: module.Welcome })),
)
const Profile = lazy(() =>
  import('./pages/auth/Account').then((module) => ({ default: module.Profile })),
)
const Legal = lazy(() =>
  import('./pages/auth/Account').then((module) => ({ default: module.Legal })),
)
const PasswordPage = lazy(() =>
  import('./pages/auth/Account').then((module) => ({ default: module.PasswordPage })),
)

function Guard({ admin = false, children }: { admin?: boolean; children: ReactNode }) {
  const { user, ready, student, admin: teacherData, loading, error, refresh, logout } = useAcademy()
  if (!ready)
    return (
      <div className="loading-screen" role="status">
        <span className="loading-ring" />
        Connecting to your academy…
      </div>
    )
  if (!user) return <Navigate to="/login" replace />
  if (user.mustChangePassword) return <Navigate to="/change-password" replace />
  if (user.role !== (admin ? 'admin' : 'student'))
    return <Navigate to={user.role === 'admin' ? '/admin' : '/'} replace />
  if (error && !(admin ? teacherData : student))
    return (
      <EmptyState
        title="Your workspace is temporarily unavailable"
        description={error}
        action={
          <>
            <button
              className="button button-primary"
              onClick={() => void refresh().catch(() => {})}
            >
              Try again
            </button>
            <button className="button button-outline" onClick={() => void logout()}>
              Sign out
            </button>
          </>
        }
      />
    )
  if (loading && !(admin ? teacherData : student))
    return (
      <div className="loading-screen" role="status">
        <span className="loading-ring" />
        Loading your records…
      </div>
    )
  if (!(admin ? teacherData : student)) return null
  return children
}

function RouteAnnouncer() {
  const { pathname } = useLocation()
  useEffect(() => {
    const page =
      pathname === '/'
        ? 'Overview'
        : pathname
            .split('/')
            .filter(Boolean)
            .map((part) => part[0].toUpperCase() + part.slice(1))
            .join(' · ')
    document.title = `${page} — Achivers Academy`
  }, [pathname])
  return null
}
function TestingPreviewNotice() {
  const { qaPreview } = useAcademy()
  if (!qaPreview) return null
  return (
    <aside className="qa-preview-banner" role="status" aria-label="Testing preview">
      <strong>Testing preview</strong>
      <span>Use the current questions. Test results are saved separately.</span>
    </aside>
  )
}
export default function App() {
  const { pathname } = useLocation()
  return (
    <ToastProvider>
      <AcademyProvider>
        <RouteAnnouncer />
        <TestingPreviewNotice />
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <PageBoundary key={pathname}>
          <Suspense
            fallback={
              <div className="loading-screen" role="status">
                <span className="loading-ring" />
                Preparing your workspace…
              </div>
            }
          >
            <Routes>
              <Route
                element={
                  <Guard>
                    <PortalLayout />
                  </Guard>
                }
              >
                <Route index element={<Dashboard />} />
                <Route path="practice" element={<Practice />} />
                <Route path="practice/:testId" element={<Instructions />} />
                <Route path="mock-tests" element={<Practice mock />} />
                <Route path="performance" element={<Performance />} />
                <Route path="history" element={<History />} />
                <Route path="results/:attemptId" element={<Results />} />
                <Route path="profile" element={<Profile />} />
              </Route>
              <Route
                path="admin"
                element={
                  <Guard admin>
                    <PortalLayout admin />
                  </Guard>
                }
              >
                <Route index element={<AdminDashboard />} />
                <Route path="students" element={<Students />} />
                <Route path="subscriptions" element={<Students subscriptions />} />
                <Route path="payments" element={<Payments />} />
                <Route path="questions" element={<Questions />} />
                <Route path="tests" element={<TestManagement />} />
                <Route path="reports" element={<Reports />} />
                <Route path="audit" element={<Reports audit />} />
                <Route path="settings" element={<Profile admin />} />
                <Route path="results/:attemptId" element={<Results />} />
              </Route>
              <Route
                path="exam/:testId"
                element={
                  <Guard>
                    <Exam />
                  </Guard>
                }
              />
              <Route path="change-password" element={<PasswordPage />} />
              <Route path="login" element={<Login />} />
              <Route path="welcome" element={<Welcome />} />
              <Route path="privacy" element={<Legal />} />
              <Route path="terms" element={<Legal terms />} />
              <Route
                path="*"
                element={
                  <div className="not-found">
                    <EmptyState
                      title="A little off the learning path."
                      description="This page isn’t available. Your workspace is right here."
                      action={
                        <Link className="button button-primary" to="/">
                          Return to dashboard
                        </Link>
                      }
                    />
                  </div>
                }
              />
            </Routes>
          </Suspense>
        </PageBoundary>
      </AcademyProvider>
    </ToastProvider>
  )
}
