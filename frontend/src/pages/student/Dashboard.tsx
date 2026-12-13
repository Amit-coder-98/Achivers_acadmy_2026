import { Link } from 'react-router-dom'
import {
  BookOpen,
  CalendarDays,
  CheckCheck,
  Clock3,
  Flame,
  Play,
  ShieldCheck,
  Target,
  Trophy,
} from 'lucide-react'
import { Badge, EmptyState, PageTitle, Progress, SubjectIcon } from '../../components/ui'
import { MetricCard, SectionHeading, StudyIllustration } from '../../components/visuals'
import { useAcademy } from '../../store/AcademyContext'
import { useAppSelector } from '../../store'
import { formatDate } from '../../utils/format'
import type { Subject } from '../../types'

export function SubjectCard({ subject }: { subject: Subject }) {
  const { student } = useAcademy()
  const test = student?.tests.find((item) => item.subject === subject.code)
  const count = test?.questionCount ?? subject.questionCount ?? 0
  return (
    <Link
      to={`/practice/${test?.id || subject.code.toLowerCase()}`}
      className={`subject-card visual-subject subject-${subject.color}`}
    >
      <div className="subject-card-top">
        <SubjectIcon name={subject.icon} color={subject.color} size={25} />
        <span className="subject-card-count">{count} MCQs</span>
      </div>
      <h3>{subject.shortName}</h3>
      <span className="subject-topic-preview">{subject.topics.slice(0, 2).join(' · ')}</span>
      <div className="subject-card-progress">
        <div className="subject-progress-label">
          <span>Coverage</span>
          <strong>{subject.progress}%</strong>
        </div>
        <Progress value={subject.progress} label={`${subject.shortName} coverage`} />
      </div>
      <div className="subject-card-bottom">
        <span>
          <Clock3 size={14} />
          {Math.round((test?.durationSeconds || 3600) / 60)} min
        </span>
        <span className="practice-link">
          {count ? 'Practice' : 'View subject'}
          <Play size={13} />
        </span>
      </div>
    </Link>
  )
}

export default function Dashboard() {
  const { student } = useAcademy()
  const { subjects, weeklyActivity, history, subscription, tests } = student!
  const name = useAppSelector((state) => state.session.name)
  const draft = useAppSelector((state) => state.exam.draft) || student!.activeAttempt
  const total = history.length
  const average = total
    ? history.reduce((sum, attempt) => sum + (attempt.score / attempt.total) * 100, 0) / total
    : 0
  const practiced = history.reduce((sum, attempt) => sum + attempt.total - attempt.skipped, 0)
  const weeklyTotal = weeklyActivity.reduce((sum, day) => sum + day.questions, 0)
  const activeDays = weeklyActivity.filter((day) => day.questions > 0).length
  const chartMax = Math.max(1, ...weeklyActivity.map((day) => day.questions))
  const recommended = [...subjects].sort((a, b) => a.progress - b.progress).slice(0, 2)
  return (
    <>
      <PageTitle
        eyebrow="YOUR LEARNING SPACE"
        title={`Welcome back, ${name.split(' ')[0]}.`}
        action={
          <Badge tone={subscription.active ? 'green' : 'amber'}>
            <ShieldCheck size={14} />
            {subscription.status} access
          </Badge>
        }
      />
      <div className="learning-dashboard">
        <div className="learning-main">
          <section className="learning-hero">
            <div className="learning-hero-copy">
              <span className="hero-course-tag">
                <BookOpen size={14} /> MPSC Staff Nurse · Prelims
              </span>
              <h2>
                {draft
                  ? 'Ready to pick up\nwhere you left off?'
                  : 'A little practice.\nA step closer.'}
              </h2>
              <p>{draft ? draft.title : 'Your next practice session starts here.'}</p>
              <div className="hero-actions">
                <Link
                  className="button button-gold"
                  to={draft ? `/exam/${draft.testId}` : '/practice'}
                >
                  <Play size={16} fill="currentColor" />
                  {draft ? 'Resume test' : 'Start practice'}
                </Link>
                <Link className="hero-secondary-link" to="/performance">
                  View progress
                </Link>
              </div>
              {draft && (
                <span className="hero-session-note">
                  <Clock3 size={14} />
                  Your original test timer is still running
                </span>
              )}
            </div>
            <StudyIllustration />
          </section>
          <div className="metric-grid student-metrics">
            <MetricCard
              icon={CheckCheck}
              label="Tests completed"
              value={total.toLocaleString('en-IN')}
              tone="blue"
            />
            <MetricCard
              icon={Target}
              label="Average score"
              value={`${average.toFixed(1)}%`}
              tone="green"
            />
            <MetricCard
              icon={BookOpen}
              label="Questions practiced"
              value={practiced.toLocaleString('en-IN')}
              tone="purple"
            />
          </div>
          <section className="learning-subjects">
            <SectionHeading
              title="Choose your subject"
              meta={`${subjects.length} subjects`}
              action={
                <Link className="text-link" to="/practice">
                  View syllabus
                </Link>
              }
            />
            <div className="subject-grid dashboard-subject-grid">
              {subjects.map((subject) => (
                <SubjectCard key={subject.code} subject={subject} />
              ))}
            </div>
          </section>
          <section className="visual-panel recent-practice-panel">
            <SectionHeading
              title="Recent practice"
              action={
                <Link className="text-link" to="/history">
                  View all
                </Link>
              }
            />
            {history.length ? (
              <div className="recent-practice-list">
                {history.slice(0, 3).map((attempt) => (
                  <Link
                    className="recent-practice-row"
                    key={attempt.id}
                    to={`/results/${attempt.id}`}
                  >
                    <span className="recent-test-symbol">
                      <BookOpen size={20} />
                    </span>
                    <span className="recent-test-copy">
                      <strong>{attempt.title}</strong>
                      <small>{formatDate(attempt.completedAt, true)}</small>
                    </span>
                    <span className="recent-test-score">
                      <strong>
                        {attempt.score}
                        <small> / {attempt.total}</small>
                      </strong>
                      <span>View result</span>
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState
                title="Your first result starts here"
                description="Complete a practice test to see your progress."
                action={
                  <Link className="button button-outline" to="/practice">
                    Explore subjects
                  </Link>
                }
              />
            )}
          </section>
        </div>
        <aside className="learning-side">
          <section className="visual-panel weekly-panel">
            <SectionHeading
              title="This week"
              action={
                <span className="weekly-flame">
                  <Flame size={19} />
                </span>
              }
            />
            <div className="weekly-total">
              <strong>{weeklyTotal}</strong>
              <span>questions practiced</span>
            </div>
            <div
              className="visual-week-chart"
              role="img"
              aria-label={weeklyActivity
                .map((day) => `${day.day}: ${day.questions} questions`)
                .join(', ')}
            >
              {weeklyActivity.map((day, index) => (
                <div className="week-chart-column" key={`${day.day}-${index}`}>
                  <div className="week-bar-space">
                    <span
                      className={day.questions === chartMax ? 'week-bar peak' : 'week-bar'}
                      style={{ height: `${(day.questions / chartMax) * 100}%` }}
                      title={`${day.questions} questions`}
                    />
                  </div>
                  <span>{day.day.slice(0, 1)}</span>
                </div>
              ))}
            </div>
            <div className="week-summary">
              <span className="week-days">
                <strong>{activeDays}</strong> / 7 days active
              </span>
              <span>Keep your rhythm</span>
            </div>
          </section>
          <section className="visual-panel next-step-panel">
            <SectionHeading title="Keep exploring" />
            {recommended.map((subject) => {
              const test = tests.find((item) => item.subject === subject.code)
              return (
                <Link
                  className="focus-subject"
                  key={subject.code}
                  to={`/practice/${test?.id || subject.code.toLowerCase()}`}
                >
                  <SubjectIcon name={subject.icon} color={subject.color} size={19} />
                  <span>
                    <strong>{subject.shortName}</strong>
                    <small>{subject.progress}% coverage</small>
                  </span>
                  <Play size={15} />
                </Link>
              )
            })}
          </section>
          <section className="mock-invite">
            <span className="mock-invite-icon">
              <Trophy size={26} />
            </span>
            <Badge tone="amber">EXAM PRACTICE</Badge>
            <h3>Bring it all together.</h3>
            <p>All subjects. One timed test.</p>
            <Link className="button button-primary" to="/mock-tests">
              Explore mock tests
            </Link>
          </section>
          <Link to="/profile" className="access-summary">
            <span className="access-summary-icon">
              <CalendarDays size={21} />
            </span>
            <span>
              <strong>Your course access</strong>
              <small>
                {subscription.expires
                  ? `Until ${formatDate(subscription.expires)}`
                  : 'Contact your teacher'}
              </small>
            </span>
            <ShieldCheck size={18} />
          </Link>
          {student!.demo && (
            <span className="sample-data-label">Sample content · Practice mode</span>
          )}
        </aside>
      </div>
    </>
  )
}
