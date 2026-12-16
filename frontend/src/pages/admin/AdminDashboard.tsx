import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  BookOpen,
  ClipboardCheck,
  Clock3,
  CreditCard,
  FileText,
  GraduationCap,
  Plus,
  Users,
} from 'lucide-react'
import { Badge, EmptyState, PageTitle, Progress } from '../../components/ui'
import { MetricCard, ProgressRing, SectionHeading } from '../../components/visuals'
import { useAdminData } from '../../store/AdminData'
import { formatDate } from '../../utils/format'

export default function AdminDashboard() {
  const { students, audit, subjectPerformance, questions, tests, payments } = useAdminData()
  const active = students.filter((student) => student.status === 'Active').length
  const expired = students.filter((student) => student.status === 'Expired').length
  const attempts = students.reduce((sum, student) => sum + student.attempts, 0)
  const currentQuestions = questions.filter((question) => !question.archived)
  const reviewed = currentQuestions.filter((question) => question.reviewed).length
  const needsReview = currentQuestions.length - reviewed
  const published = tests.filter((test) => test.status === 'PUBLISHED' && !test.superseded).length
  const readiness = currentQuestions.length ? (reviewed / currentQuestions.length) * 100 : 0
  const renewals = [...students]
    .filter((student) => student.status === 'Active' && student.expires)
    .sort((a, b) => a.expires.localeCompare(b.expires))
    .slice(0, 3)
  const collected = payments.reduce((sum, payment) => sum + payment.amount, 0)
  return (
    <>
      <PageTitle
        eyebrow="TEACHER WORKSPACE"
        title="Academy overview"
        action={
          <Link className="button button-primary" to="/admin/students?enroll=1">
            <Plus size={17} />
            Enroll a student
          </Link>
        }
      />
      <div className="metric-grid admin-metrics">
        <MetricCard icon={Users} label="Total students" value={students.length} tone="blue" />
        <MetricCard icon={GraduationCap} label="Active access" value={active} tone="green" />
        <MetricCard icon={Clock3} label="Expired access" value={expired} tone="amber" />
        <MetricCard icon={ClipboardCheck} label="Completed tests" value={attempts} tone="purple" />
      </div>
      <section className="admin-action-strip" aria-label="Academy actions">
        {[
          {
            to: '/admin/questions',
            icon: BookOpen,
            title: 'Question bank',
            detail: `${needsReview} to review`,
            color: 'blue',
          },
          {
            to: '/admin/tests',
            icon: FileText,
            title: 'Manage tests',
            detail: `${published} published`,
            color: 'purple',
          },
          {
            to: '/admin/payments',
            icon: CreditCard,
            title: 'Fee records',
            detail: `₹${collected.toLocaleString('en-IN')} collected`,
            color: 'green',
          },
        ].map(({ to, icon: Icon, title, detail, color }) => (
          <Link to={to} key={to}>
            <span className={`action-strip-icon tone-${color}`}>
              <Icon size={21} />
            </span>
            <span>
              <strong>{title}</strong>
              <small>{detail}</small>
            </span>
          </Link>
        ))}
      </section>
      <div className="academy-dashboard-grid">
        <section className="visual-panel academy-chart-panel">
          <SectionHeading
            title="Subject performance"
            meta="Average score %"
            action={
              <Link className="text-link" to="/admin/reports">
                View reports
              </Link>
            }
          />
          {subjectPerformance.length ? (
            <div
              className="academy-chart"
              role="img"
              aria-label={`Subject average scores: ${subjectPerformance.map((row) => `${row.subject} ${row.average}%`).join(', ')}`}
            >
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={subjectPerformance}
                  margin={{ left: -16, top: 15, right: 5, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#e8edf4" />
                  <XAxis
                    dataKey="subject"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#6f7e92', fontSize: 12 }}
                    dy={10}
                  />
                  <YAxis
                    domain={[-25, 100]}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#6f7e92', fontSize: 12 }}
                  />
                  <Tooltip
                    cursor={{ fill: '#f1f5fb' }}
                    contentStyle={{ borderRadius: 12, border: '1px solid #e6ebf2', fontSize: 14 }}
                  />
                  <Bar
                    dataKey="average"
                    name="Average score %"
                    fill="#446caa"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="Performance will appear here"
              description="Completed student tests populate this chart."
            />
          )}
        </section>
        <section className="visual-panel content-health-panel">
          <SectionHeading title="Content readiness" />
          <ProgressRing
            value={readiness}
            label={`${reviewed} of ${currentQuestions.length} questions reviewed`}
            size={134}
          >
            <strong>{Math.round(readiness)}%</strong>
            <span>reviewed</span>
          </ProgressRing>
          <div className="content-health-legend">
            <span>
              <i className="legend-dot reviewed-dot" />
              Reviewed<strong>{reviewed}</strong>
            </span>
            <span>
              <i className="legend-dot pending-dot" />
              Awaiting review<strong>{needsReview}</strong>
            </span>
          </div>
          <Link className="button button-outline" to="/admin/questions">
            Review question bank
          </Link>
        </section>
        <section className="visual-panel academy-students-panel">
          <SectionHeading
            title="Students"
            meta={`${students.length} enrolled`}
            action={
              <Link className="text-link" to="/admin/students">
                View all
              </Link>
            }
          />
          {students.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>STUDENT</th>
                    <th>ACCESS</th>
                    <th>AVERAGE</th>
                  </tr>
                </thead>
                <tbody>
                  {students.slice(0, 5).map((student) => (
                    <tr key={student.id}>
                      <td>
                        <Link to={`/admin/students?student=${student.id}`} className="student-cell">
                          <span className={`avatar tone-${student.color}`}>{student.initials}</span>
                          <span>
                            <strong>{student.name}</strong>
                            <small>{student.username}</small>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <Badge
                          tone={
                            student.status === 'Active'
                              ? 'green'
                              : student.status === 'Expired'
                                ? 'amber'
                                : 'rose'
                          }
                        >
                          {student.status}
                        </Badge>
                      </td>
                      <td>
                        <span className="table-score">
                          <strong>{student.average}%</strong>
                          <Progress value={student.average} />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="Welcome your first student"
              description="Enroll a student to get started."
            />
          )}
        </section>
        <section className="visual-panel renewal-visual-panel">
          <SectionHeading
            title="Next renewals"
            action={<Badge tone="amber">{expired} expired</Badge>}
          />
          {renewals.length ? (
            renewals.map((student) => (
              <Link
                className="renewal-visual-row"
                to={`/admin/subscriptions?student=${student.id}`}
                key={student.id}
              >
                <span className={`avatar tone-${student.color}`}>{student.initials}</span>
                <span>
                  <strong>{student.name}</strong>
                  <small>{formatDate(student.expires)}</small>
                </span>
                <Clock3 size={17} />
              </Link>
            ))
          ) : (
            <p className="quiet-empty">No active subscriptions to renew.</p>
          )}
          <Link className="text-link" to="/admin/subscriptions">
            Manage subscriptions
          </Link>
        </section>
      </div>
      <section className="visual-panel academy-activity-panel">
        <SectionHeading
          title="Recent activity"
          action={
            <Link className="text-link" to="/admin/audit">
              View activity log
            </Link>
          }
        />
        {audit.length ? (
          <div className="compact-activity-grid">
            {audit.slice(0, 3).map((event) => (
              <div className="compact-activity" key={event.id}>
                <span className="activity-event-icon">
                  <ClipboardCheck size={18} />
                </span>
                <div>
                  <strong>{event.action}</strong>
                  <span>{event.actor}</span>
                  <small>{formatDate(event.time, true)}</small>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="quiet-empty">Academy actions will appear here.</p>
        )}
      </section>
    </>
  )
}
