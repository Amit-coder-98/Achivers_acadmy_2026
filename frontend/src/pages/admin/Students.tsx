import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  CalendarDays,
  Check,
  Clock3,
  Copy,
  Download,
  Eye,
  Plus,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react'
import { Badge, EmptyState, Modal, PageTitle, Select, useToast } from '../../components/ui'
import { SearchBox } from '../../layouts/PortalLayout'
import { MetricCard } from '../../components/visuals'
import { useAdminData } from '../../store/AdminData'
import { api, errorMessage } from '../../services/api'
import type { AttemptResult, StudentRecord } from '../../types'
import { downloadCsv, formatDate, today, futureDate } from '../../utils/format'

export default function Students({ subscriptions = false }: { subscriptions?: boolean }) {
  const { students, refresh, refreshVersion } = useAdminData()
  const [search, setSearch] = useState(''),
    [status, setStatus] = useState('all'),
    [page, setPage] = useState(1)
  const [enroll, setEnroll] = useState(false),
    [selected, setSelected] = useState<StudentRecord | null>(null)
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [attempts, setAttempts] = useState<AttemptResult[]>([]),
    [studentName, setStudentName] = useState('')
  const [credentials, setCredentials] = useState<{ username: string; password: string } | null>(
    null,
  )
  const [copyStatus, setCopyStatus] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const loginUrl = new URL('/login', window.location.origin).href
  const shareMessage = credentials ? `Welcome to Achivers Academy!\n\nWebsite: ${loginUrl}\nUsername: ${credentials.username}\nPassword: ${credentials.password}\n\nSign in and choose a new password to secure your account.` : ''
  const operationId = useRef(crypto.randomUUID()),
    [params, setParams] = useSearchParams(),
    toast = useToast()
  useEffect(() => {
    if (params.get('enroll') === '1') {
      setEnroll(true)
      setParams({}, { replace: true })
    }
  }, [params, setParams])
  useEffect(() => {
    const id = params.get('student')
    if (id) {
      const student = students.find((item) => item.id === id)
      if (student) {
        setSelected(student)
        setError('')
        setParams({}, { replace: true })
      }
    }
  }, [params, students, setParams])
  useEffect(() => {
    let active = true
    setAttempts([])
    setStudentName(selected?.name || '')
    if (selected)
      api
        .get(`/admin/students/${selected.id}/attempts`)
        .then((response) => {
          if (active) setAttempts(response.data)
        })
        .catch((failure) => {
          if (active) setError(errorMessage(failure))
        })
    return () => {
      active = false
    }
  }, [selected?.id, refreshVersion])
  const filtered = students.filter(
    (student) =>
      `${student.name} ${student.username}`.toLowerCase().includes(search.toLowerCase()) &&
      (status === 'all' || student.status === status),
  )
  const pageSize = 6
  useEffect(() => {
    setPage((current) => Math.min(current, Math.max(1, Math.ceil(filtered.length / pageSize))))
  }, [filtered.length])
  const createStudent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const response = await api.post('/admin/students', {
        operationId: operationId.current,
        name: data.get('name'),
        username: data.get('username'),
        password: data.get('password'),
        expires: data.get('expires'),
        amount: Number(data.get('fee')),
        method: data.get('method'),
        verified: data.get('verified') === 'on',
      })
      setEnroll(false)
      setPage(1)
      operationId.current = crypto.randomUUID()
      if (response.data.temporaryPassword)
        setCredentials({
          username: response.data.student.username,
          password: response.data.temporaryPassword,
        })
      setCopyStatus('')
      toast('Student enrolled. The verified payment and subscription have been saved.')
      await refresh()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  const updateStatus = async () => {
    if (!selected) return
    setBusy(true)
    setError('')
    try {
      const { data } = await api.patch(`/admin/students/${selected.id}`, {
        status: selected.status === 'Suspended' ? 'Active' : 'Suspended',
      })
      setSelected(data)
      await refresh()
      toast(`Student access is ${data.status.toLowerCase()}. Previous sessions were revoked.`)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  const renew = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selected) return
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await api.post(`/admin/students/${selected.id}/subscriptions`, {
        operationId: operationId.current,
        expires: data.get('expires'),
        amount: Number(data.get('amount')),
        method: data.get('method'),
        verified: data.get('verified') === 'on',
      })
      await refresh()
      setSelected(null)
      operationId.current = crypto.randomUUID()
      toast('Subscription renewed and verified payment recorded.')
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  const reset = async () => {
    if (!selected) return
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post(`/admin/students/${selected.id}/reset-password`)
      setCredentials({ username: selected.username, password: data.temporaryPassword })
      setCopyStatus('')
      setSelected(null)
      await refresh()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  const saveName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selected) return
    setBusy(true)
    setError('')
    try {
      const { data } = await api.patch(`/admin/students/${selected.id}`, { name: studentName })
      setSelected(data)
      await refresh()
      toast('Student details updated.')
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="ACADEMY MANAGEMENT"
        title={subscriptions ? 'Subscriptions' : 'Students'}
        action={
          <button
            className="button button-primary"
            onClick={() => {
              setError('')
              operationId.current = crypto.randomUUID()
              setEnroll(true)
            }}
          >
            <Plus size={17} />
            Enroll a student
          </button>
        }
      />
      <div className="metric-grid collection-metrics">
        <MetricCard icon={Users} label="Total students" value={students.length} />
        <MetricCard
          icon={ShieldCheck}
          label="Active"
          tone="green"
          value={students.filter((student) => student.status === 'Active').length}
        />
        <MetricCard
          icon={Clock3}
          label="Expired"
          tone="amber"
          value={students.filter((student) => student.status === 'Expired').length}
        />
        <MetricCard
          icon={UserRound}
          label="Suspended"
          tone="purple"
          value={students.filter((student) => student.status === 'Suspended').length}
        />
      </div>
      <div className="panel">
        <div className="filter-toolbar table-toolbar">
          <SearchBox
            value={search}
            onChange={(value) => {
              setSearch(value)
              setPage(1)
            }}
            placeholder="Search by name or username…"
          />
          <div className="toolbar-group">
            <Select
              aria-label="Student status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
            >
              <option value="all">All statuses</option>
              <option>Active</option>
              <option>Expired</option>
              <option>Suspended</option>
            </Select>
            <button
              className="button button-outline"
              onClick={() =>
                downloadCsv('achivers-academy-students.csv', [
                  ['ID', 'Name', 'Username', 'Status', 'Valid until', 'Attempts', 'Average'],
                  ...filtered.map((student) => [
                    student.id,
                    student.name,
                    student.username,
                    student.status,
                    student.expires,
                    student.attempts,
                    student.average,
                  ]),
                ])
              }
            >
              <Download size={16} />
              <span className="hide-mobile">Export</span>
            </button>
          </div>
        </div>
        {filtered.length ? (
          <>
            <div className="table-scroll">
              <table className="student-directory">
                <thead>
                  <tr>
                    <th>STUDENT</th>
                    <th>STATUS</th>
                    <th>VALID UNTIL</th>
                    <th>ATTEMPTS</th>
                    <th>AVG. SCORE</th>
                    <th>MANAGE</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice((page - 1) * pageSize, page * pageSize).map((student) => (
                    <tr key={student.id}>
                      <td data-label="Student">
                        <span className="student-cell">
                          <span className={`avatar tone-${student.color}`}>{student.initials}</span>
                          <span>
                            <strong>{student.name}</strong>
                            <small>{student.username}</small>
                          </span>
                        </span>
                      </td>
                      <td data-label="Status">
                        <Badge
                          tone={
                            student.status === 'Active'
                              ? 'green'
                              : student.status === 'Expired'
                                ? 'amber'
                                : 'rose'
                          }
                        >
                          <span className="status-dot" />
                          {student.status}
                        </Badge>
                      </td>
                      <td data-label="Valid until">{student.expires ? formatDate(student.expires) : 'Not assigned'}</td>
                      <td data-label="Attempts">{student.attempts}</td>
                      <td data-label="Average score">{student.average}%</td>
                      <td data-label="Manage">
                        <button
                          className="icon-button"
                          aria-label={`View ${student.name}`}
                          onClick={() => {
                            operationId.current = crypto.randomUUID()
                            setSelected(student)
                            setError('')
                          }}
                        >
                          <Eye size={18} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-pagination">
              <span>{filtered.length} students</span>
              <div>
                <button
                  className="button button-outline button-small"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </button>
                <span>
                  {page} / {Math.ceil(filtered.length / pageSize)}
                </span>
                <button
                  className="button button-outline button-small"
                  disabled={page * pageSize >= filtered.length}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        ) : (
          <EmptyState
            title="No students match this search"
            description="Try a different name, username, or status."
          />
        )}
      </div>
      {enroll && (
        <Modal
          title="Enroll a student"
          description="Create a student account after independently verifying receipt of fees."
          onClose={() => {
            if (!busy) setEnroll(false)
          }}
        >
          <form onSubmit={(event) => void createStudent(event)} className="form-stack">
            <label>
              Full name
              <input
                name="name"
                placeholder="e.g. Anjali Patil"
                required
                minLength={2}
                maxLength={80}
              />
            </label>
            <label>
              Username
              <input
                name="username"
                placeholder="e.g. anjali.patil"
                required
                pattern="[a-zA-Z0-9._-]{3,40}"
                title="3–40 letters, numbers, dots, underscores or hyphens"
              />
            </label>
            <label htmlFor="student-initial-password">
              Initial password
              <input id="student-initial-password" aria-describedby="student-password-hint" name="password" type={showNewPassword ? 'text' : 'password'} autoComplete="new-password" minLength={12} maxLength={200} placeholder="Choose at least 12 characters" required />
            </label>
            <small id="student-password-hint" className="muted">The student will choose a new password on first sign-in.</small>
            <label className="agreement">
              <input type="checkbox" checked={showNewPassword} onChange={event => setShowNewPassword(event.target.checked)} />
              <span>Show initial password</span>
            </label>
            <div className="form-row">
              <label>
                Access valid until
                <input
                  type="date"
                  name="expires"
                  defaultValue={futureDate(90)}
                  min={today()}
                  required
                />
              </label>
              <label>
                Fee collected (₹)
                <input
                  name="fee"
                  type="number"
                  min="1"
                  max="100000"
                  step="0.01"
                  placeholder="e.g. 1500"
                  required
                />
              </label>
            </div>
            <label>
              Payment method
              <Select name="method">
                <option>UPI</option>
                <option>Cash</option>
                <option>Bank transfer</option>
              </Select>
            </label>
            <label className="agreement">
              <input type="checkbox" name="verified" required />
              <span>I have received and verified the student’s payment.</span>
            </label>
            <div className="notice">
              <ShieldCheck size={19} />
              <p>
                The account, subscription and fee record are saved together. A temporary password
                will be displayed once.
              </p>
            </div>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="button button-primary" type="submit" disabled={busy}>
              <Plus size={17} />
              {busy ? 'Enrolling…' : 'Create student account'}
            </button>
          </form>
        </Modal>
      )}
      {selected && (
        <Modal
          title={selected.name}
          description={selected.username}
          onClose={() => {
            if (!busy) setSelected(null)
          }}
          wide
        >
          <div className="student-detail-summary">
            <span className={`avatar avatar-large tone-${selected.color}`}>
              {selected.initials}
            </span>
            <Badge tone={selected.status === 'Active' ? 'green' : 'amber'}>{selected.status}</Badge>
            <span>
              <UserRound size={16} />
              {selected.attempts} attempts · {selected.average}% average
            </span>
          </div>
          <form className="form-stack" onSubmit={(event) => void saveName(event)}>
            <label>
              Student full name
              <input
                value={studentName}
                onChange={(event) => setStudentName(event.target.value)}
                minLength={2}
                maxLength={80}
                required
              />
            </label>
            <button
              className="button button-outline"
              disabled={busy || studentName.trim() === selected.name}
            >
              Save student details
            </button>
          </form>
          <div className="subscription-detail">
            <CalendarDays size={20} />
            <span>
              Current access valid until
              <strong>{selected.expires ? formatDate(selected.expires) : 'Not assigned'}</strong>
            </span>
          </div>
          <form className="form-stack" onSubmit={(event) => void renew(event)}>
            <div className="form-row">
              <label>
                Extend access until
                <input
                  type="date"
                  name="expires"
                  defaultValue={futureDate(180)}
                  min={selected.expires > today() ? selected.expires : today()}
                  required
                />
              </label>
              <label>
                Renewal fee received (₹)
                <input name="amount" type="number" min="1" max="100000" step="0.01" required />
              </label>
            </div>
            <label>
              Payment method
              <Select name="method">
                <option>UPI</option>
                <option>Cash</option>
                <option>Bank transfer</option>
              </Select>
            </label>
            <label className="agreement">
              <input type="checkbox" name="verified" required />
              <span>I have verified receipt of the renewal fee.</span>
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="button button-primary" disabled={busy}>
              <Check size={17} />
              Renew subscription
            </button>
          </form>
          <div className="modal-actions">
            <button
              className="button button-outline"
              disabled={busy}
              onClick={() => void updateStatus()}
            >
              {selected.status === 'Suspended' ? 'Restore access' : 'Suspend access'}
            </button>
            <button className="button button-outline" disabled={busy} onClick={() => void reset()}>
              Reset student password
            </button>
          </div>
          <section className="student-attempt-list">
            <h3>Completed attempts</h3>
            {attempts.length ? (
              attempts.map((attempt) => (
                <Link className="renewal-item" key={attempt.id} to={`/admin/results/${attempt.id}`}>
                  <span>
                    <strong>{attempt.title}</strong>
                    <small>
                      {formatDate(attempt.completedAt)} · {attempt.score} / {attempt.total}
                    </small>
                  </span>
                  <Eye size={17} />
                </Link>
              ))
            ) : (
              <p className="muted">No completed attempts yet.</p>
            )}
          </section>
        </Modal>
      )}
      {credentials && (
        <Modal
          title="Temporary sign-in details"
          description="Share these credentials privately with the student. This password is shown only once; the student must replace it on first sign-in."
          onClose={() => setCredentials(null)}
        >
          <div className="credential-box">
            <label>
              Website
              <input value={loginUrl} readOnly />
            </label>
            <label>
              Username
              <input value={credentials.username} readOnly />
            </label>
            <label>
              Temporary password
              <input value={credentials.password} readOnly />
            </label>
          </div>
          <label className="share-message-label">Message for the student
            <textarea className="credential-message" aria-label="Message for the student" value={shareMessage} readOnly rows={9} />
          </label>
          <button className="button button-primary" onClick={async () => {
            try {
              await navigator.clipboard.writeText(shareMessage)
              setCopyStatus('Copied. You can paste this message into WhatsApp or email.')
            } catch {
              setCopyStatus('Copy is unavailable here. Select and copy the message above.')
            }
          }}><Copy size={17} /> Copy sign-in details</button>
          <p className="credential-copy-status" role="status">{copyStatus}</p>
          <button className="button button-primary" onClick={() => setCredentials(null)}>
            I have saved the credentials
          </button>
        </Modal>
      )}
    </>
  )
}
