import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react'
import { Badge, Brand, HelpContent, Modal, PageTitle, useToast } from '../../components/ui'
import { useAcademy } from '../../store/AcademyContext'
import { api, errorMessage } from '../../services/api'
import { formatDate } from '../../utils/format'
import { StudyIllustration } from '../../components/visuals'
export { default as Welcome } from './Welcome'

export function Login() {
  const [showPassword, setShowPassword] = useState(false),
    [error, setError] = useState(''),
    [help, setHelp] = useState(false),
    [busy, setBusy] = useState(false)
  const [username, setUsername] = useState(''),
    [password, setPassword] = useState('')
  const { login } = useAcademy()
  const navigate = useNavigate()
  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const user = await login(username, password)
      navigate(
        user.mustChangePassword ? '/change-password' : user.role === 'admin' ? '/admin' : '/',
        { replace: true },
      )
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="auth-page">
      <section className="auth-story">
        <Link to="/welcome">
          <Brand light />
        </Link>
        <div>
          <span className="hero-eyebrow">LEARN. PRACTICE. ACHIEVE.</span>
          <h1>
            A brighter future.
            <br />
            One step closer.
          </h1>
          <p>Your space for MPSC Staff Nurse preparation.</p>
          <StudyIllustration />
        </div>
        <span className="auth-story-footer">
          <ShieldCheck size={16} />
          Student & teacher workspaces
        </span>
      </section>
      <section className="auth-form-section">
        <Link className="auth-home-link" to="/welcome">
          About Achivers Academy
        </Link>
        <div className="auth-form-content">
          <Badge tone="blue">MPSC STAFF NURSE PRELIMS</Badge>
          <h2>Welcome back.</h2>
          <p>Sign in to your academy account.</p>
          <form className="form-stack" onSubmit={signIn}>
            <label>
              Username
              <input
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Student username or admin email"
                required
              />
            </label>
            <label>
              Password
              <span className="password-input">
                <input
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  required
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
            <button type="button" className="text-link auth-forgot" onClick={() => setHelp(true)}>
              Need help signing in?
            </button>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="button button-primary button-large" disabled={busy}>
              <LockKeyhole size={17} />
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
          <p className="auth-contact">
            New here? Contact your teacher for enrollment.
            <br />
            Payments and course access are managed by the academy.
          </p>
          <div className="auth-legal">
            <Link to="/privacy">Privacy notice</Link>
            <span>·</span>
            <Link to="/terms">Terms of use</Link>
          </div>
        </div>
      </section>
      {help && (
        <Modal title="Let’s get you back on track." onClose={() => setHelp(false)}>
          <HelpContent />
        </Modal>
      )}
    </div>
  )
}

function PasswordForm({ onComplete }: { onComplete: () => void }) {
  const { updateUser } = useAcademy()
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    if (data.get('new') !== data.get('confirm')) {
      setError('The new passwords do not match.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const response = await api.post('/auth/change-password', {
        currentPassword: data.get('current'),
        newPassword: data.get('new'),
      })
      await updateUser(response.data)
      onComplete()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="form-stack" onSubmit={submit}>
      <label>
        Current password
        <input
          type="password"
          name="current"
          autoComplete="current-password"
          required
          maxLength={200}
        />
      </label>
      <label>
        New password
        <input
          type="password"
          name="new"
          autoComplete="new-password"
          minLength={12}
          maxLength={200}
          required
        />
        <small className="muted">
          Use at least 12 characters and a password you haven’t used here.
        </small>
      </label>
      <label>
        Confirm new password
        <input
          type="password"
          name="confirm"
          autoComplete="new-password"
          minLength={12}
          maxLength={200}
          required
        />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button button-primary" disabled={busy}>
        {busy ? 'Updating password…' : 'Update password'}
      </button>
    </form>
  )
}

export function PasswordPage() {
  const { user, ready } = useAcademy(),
    navigate = useNavigate()
  if (!ready) return <div className="loading-screen">Connecting…</div>
  if (!user) return <Navigate to="/login" replace />
  return (
    <main className="password-page" id="main-content">
      <Brand />
      <section className="panel settings-panel">
        <Badge tone="amber">FIRST SIGN-IN</Badge>
        <h1>Make this account your own.</h1>
        <p>
          Change the temporary password supplied by your teacher before entering your workspace.
        </p>
        <PasswordForm
          onComplete={() => navigate(user.role === 'admin' ? '/admin' : '/', { replace: true })}
        />
      </section>
    </main>
  )
}

export function Profile({ admin = false }: { admin?: boolean }) {
  const { user, student, updateUser, logout } = useAcademy()
  const [passwordOpen, setPasswordOpen] = useState(false),
    [help, setHelp] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const toast = useToast(),
    navigate = useNavigate()
  if (!user) return null
  const sub = student?.subscription
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data } = await api.patch('/auth/profile', {
        name: String(new FormData(event.currentTarget).get('name')).trim(),
      })
      await updateUser(data)
      toast('Your profile has been updated.')
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <PageTitle eyebrow="YOUR ACCOUNT" title="Account settings" />
      <div className="settings-grid">
        <section className="panel settings-panel">
          <h2>Profile details</h2>
          <div className="profile-settings-identity">
            <span className="avatar avatar-large tone-purple">
              {user.name
                .split(' ')
                .map((part) => part[0])
                .slice(0, 2)
                .join('')}
            </span>
            <span>
              <strong>{user.name}</strong>
              <Badge tone="blue">{admin ? 'Teacher administrator' : 'Student'}</Badge>
            </span>
          </div>
          <form className="form-stack" onSubmit={save}>
            <label>
              Full name
              <input name="name" defaultValue={user.name} required minLength={2} maxLength={80} />
            </label>
            <label>
              Username
              <input value={user.username} readOnly />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="button button-primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
          </form>
        </section>
        <div className="settings-side">
          {sub && (
            <section className="panel settings-panel">
              <div className="flex-between">
                <h2>Course access</h2>
                <Badge tone={sub.active ? 'green' : 'amber'}>{sub.status}</Badge>
              </div>
              <dl className="subscription-dl">
                <div>
                  <dt>Course</dt>
                  <dd>MPSC Staff Nurse Prelims</dd>
                </div>
                <div>
                  <dt>Access valid until</dt>
                  <dd>{sub.expires ? formatDate(sub.expires) : 'No active subscription'}</dd>
                </div>
                <div>
                  <dt>Included</dt>
                  <dd>8 subjects & 2 mock tests</dd>
                </div>
                <div>
                  <dt>Retakes</dt>
                  <dd>Unlimited</dd>
                </div>
              </dl>
              <button className="button button-outline" onClick={() => setHelp(true)}>
                Contact teacher for renewal
              </button>
            </section>
          )}
          <section className="panel settings-panel">
            <h2>Sign-in & security</h2>
            <p>Password changes revoke your previous sessions.</p>
            <button className="button button-outline" onClick={() => setPasswordOpen(true)}>
              <LockKeyhole size={16} />
              Change password
            </button>
            <button
              className="button button-ghost"
              onClick={() =>
                void logout()
                  .then(() => navigate('/login'))
                  .catch((failure) => toast(errorMessage(failure)))
              }
            >
              Sign out
            </button>
          </section>
        </div>
      </div>
      {passwordOpen && (
        <Modal title="Change password" onClose={() => setPasswordOpen(false)}>
          <PasswordForm
            onComplete={() => {
              setPasswordOpen(false)
              toast('Password updated. Previous sessions have been revoked.')
            }}
          />
        </Modal>
      )}
      {help && (
        <Modal title="Contact your teacher" onClose={() => setHelp(false)}>
          <HelpContent />
        </Modal>
      )}
    </>
  )
}

export function Legal({ terms = false }: { terms?: boolean }) {
  return (
    <div className="legal-page">
      <Link to="/welcome">
        <Brand />
      </Link>
      <Badge>Academy information</Badge>
      <h1>{terms ? 'Terms of use' : 'Privacy policy'}</h1>
      <p className="lead">
        Achivers Academy provides practice for the MPSC Staff Nurse preliminary examination.
      </p>
      <h2>{terms ? 'Enrollment and access' : 'What the academy stores'}</h2>
      <p>
        {terms
          ? 'Teachers collect and verify fees directly, create student accounts, and assign subscription validity. Fees, refunds and final course policies must be confirmed with your teacher.'
          : 'The service stores account details, verified payment records, subscription dates, examination answers, and results. Authorised teachers can review students’ preparation and attributable administration records.'}
      </p>
      <h2>{terms ? 'Practice examinations' : 'Sessions and recovery'}</h2>
      <p>
        {terms
          ? 'Correct answers earn one mark, incorrect answers lose one-quarter mark, and skipped questions score zero. Each test has a time limit. You can review your answers and explanations after submission.'
          : 'Sign-in uses HttpOnly session cookies. Passwords are stored as secure hashes. Unsaved answer indices may temporarily remain in your browser for recovery; they are cleared after submission or sign-out.'}
      </p>
      <h2>Contact your teacher</h2>
      <p>
        Contact your academy administrator about enrollment, access, data corrections or account support.
      </p>
      <Link className="button button-primary" to="/">
        Return to workspace
      </Link>
    </div>
  )
}
