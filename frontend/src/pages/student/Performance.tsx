import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { BarChart3, ChevronRight, Download, Target, TrendingUp, Trophy } from 'lucide-react'
import { Badge, EmptyState, PageTitle, Progress, Select, SubjectIcon } from '../../components/ui'
import { useAcademy } from '../../store/AcademyContext'
import { downloadCsv, formatDate } from '../../utils/format'
import { SearchBox } from '../../layouts/PortalLayout'

export function useHistory() {
  return useAcademy().student!.history
}

export default function Performance() {
  const { subjects, tests } = useAcademy().student!
  const history = useHistory()
  const [range, setRange] = useState('all')
  const all = range === 'last3' ? history.slice(0, 3) : history
  const chart = [...all].reverse().map((attempt) => ({
    date: formatDate(attempt.completedAt, true),
    score: Math.round((attempt.score / attempt.total) * 1000) / 10,
    accuracy: attempt.accuracy,
  }))
  const average =
    all.reduce((sum, attempt) => sum + (attempt.score / attempt.total) * 100, 0) / (all.length || 1)
  const best = all.length
    ? Math.max(...all.map((attempt) => (attempt.score / attempt.total) * 100))
    : 0
  return (
    <>
      <PageTitle
        eyebrow="YOUR LEARNING INSIGHTS"
        title="My performance"
        action={
          <Select
            aria-label="Performance period"
            value={range}
            onChange={(event) => setRange(event.target.value)}
          >
            <option value="all">All attempts</option>
            <option value="last3">Last 3 attempts</option>
          </Select>
        }
      />
      <div className="stats-grid performance-stats">
        {[
          { label: 'Tests completed', value: all.length, Icon: BarChart3, color: 'blue' },
          { label: 'Average score', value: `${average.toFixed(1)}%`, Icon: Target, color: 'green' },
          { label: 'Personal best', value: `${best.toFixed(1)}%`, Icon: Trophy, color: 'amber' },
        ].map((item) => (
          <div className="stat-card" key={item.label}>
            <span className={`stat-icon tone-${item.color}`}>
              <item.Icon size={19} />
            </span>
            <span className="stat-label">{item.label}</span>
            <strong>{item.value}</strong>
          </div>
        ))}
      </div>
      <section className="panel performance-chart">
        <div className="section-heading">
          <div>
            <h2>Score trend</h2>
          </div>
          <Badge tone="blue">
            <TrendingUp size={13} />
            Score as %
          </Badge>
        </div>
        {chart.length ? (
          <div className="line-chart">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={chart} margin={{ top: 15, right: 22, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="4 5" vertical={false} stroke="#e8ebef" />
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: '#7c8793' }}
                  dy={10}
                />
                <YAxis
                  domain={[-25, 100]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: '#7c8793' }}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 10, border: '1px solid #e5e8ed', fontSize: 13 }}
                />
                <Line
                  type="monotone"
                  dataKey="score"
                  name="Score %"
                  stroke="#234f72"
                  strokeWidth={3}
                  dot={{ r: 4, fill: '#fff', strokeWidth: 2 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState
            title="Your progress starts with a test"
            description="Complete a practice test to see your score trend."
            action={
              <Link className="button button-outline" to="/practice">
                Start practice
              </Link>
            }
          />
        )}
      </section>
      <section className="panel subject-breakdown">
        <div className="section-heading">
          <div>
            <h2>Subject performance</h2>
          </div>
        </div>
        {subjects.map((subject) => {
          const attempts = all.flatMap((item) =>
            (item.breakdown || []).filter((row) => row.subject === subject.code),
          )
          const questions = attempts.reduce((sum, item) => sum + item.total, 0)
          const avg = questions
            ? (attempts.reduce((sum, item) => sum + item.correct - item.incorrect * 0.25, 0) /
                questions) *
              100
            : 0
          return (
            <div className="subject-performance-row" key={subject.code}>
              <SubjectIcon name={subject.icon} color={subject.color} size={18} />
              <span>
                {subject.shortName}
                <small>
                  {attempts.length} completed {attempts.length === 1 ? 'attempt' : 'attempts'}
                </small>
              </span>
              <Progress value={avg} />
              <strong>{attempts.length ? `${avg.toFixed(1)}%` : '—'}</strong>
              <Link
                to={`/practice/${tests.find((test) => test.subject === subject.code)?.id || subject.code.toLowerCase()}`}
                className="table-action"
                aria-label={`Practice ${subject.name}`}
              >
                <ChevronRight size={17} />
              </Link>
            </div>
          )
        })}
      </section>
    </>
  )
}

export function AttemptHistory() {
  const { tests } = useAcademy().student!
  const history = useHistory()
  const [search, setSearch] = useState('')
  const [type, setType] = useState('all')
  const [page, setPage] = useState(1)
  const filtered = history.filter(
    (item) =>
      item.title.toLowerCase().includes(search.toLowerCase()) &&
      (type === 'all' ||
        (tests.find((test) => test.id === item.testId)?.type ||
          ((item.breakdown?.length || 0) > 1 ? 'mock' : 'practice')) === type),
  )
  const pageSize = 8
  useEffect(() => {
    setPage((current) => Math.min(current, Math.max(1, Math.ceil(filtered.length / pageSize))))
  }, [filtered.length])
  const exportRows = () =>
    downloadCsv('achivers-academy-attempt-history.csv', [
      ['Test', 'Date', 'Score', 'Total', 'Accuracy'],
      ...filtered.map((item) => [
        item.title,
        item.completedAt,
        item.score,
        item.total,
        item.accuracy,
      ]),
    ])
  return (
    <>
      <PageTitle
        eyebrow="YOUR LEARNING RECORD"
        title="Attempt history"
        action={
          <button className="button button-outline" onClick={exportRows}>
            <Download size={16} />
            Export history
          </button>
        }
      />
      <div className="panel">
        <div className="filter-toolbar table-toolbar">
          <SearchBox
            value={search}
            onChange={(value) => {
              setSearch(value)
              setPage(1)
            }}
            placeholder="Search test history…"
          />
          <Select
            aria-label="Filter by test type"
            value={type}
            onChange={(event) => {
              setType(event.target.value)
              setPage(1)
            }}
          >
            <option value="all">All test types</option>
            <option value="practice">Subject practice</option>
            <option value="mock">Mock tests</option>
          </Select>
        </div>
        {filtered.length ? (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>TEST NAME</th>
                    <th>COMPLETED</th>
                    <th>SCORE</th>
                    <th>ACCURACY</th>
                    <th>RESULT</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice((page - 1) * pageSize, page * pageSize).map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong className="cell-title">{item.title}</strong>
                        <small className="cell-subtitle">
                          {tests.find((test) => test.id === item.testId)?.type === 'mock'
                            ? 'Mixed mock test'
                            : 'Subject practice'}{' '}
                          {item.demo ? '· Development sample' : '· Completed attempt'}
                        </small>
                      </td>
                      <td>{formatDate(item.completedAt)}</td>
                      <td>
                        <strong>{item.score}</strong>
                        <span className="muted"> / {item.total}</span>
                      </td>
                      <td>
                        <Badge tone={item.accuracy >= 75 ? 'green' : 'amber'}>
                          {item.accuracy}%
                        </Badge>
                      </td>
                      <td>
                        <Link className="text-link" to={`/results/${item.id}`}>
                          View result
                          <ChevronRight size={15} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-pagination">
              <span>{filtered.length} attempts</span>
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
            title={history.length ? 'No attempts match your search' : 'No completed tests yet'}
            description={
              history.length
                ? 'Try another test name or choose a different test type.'
                : 'Complete a practice test to see your results here.'
            }
            action={
              !history.length && (
                <Link className="button button-primary" to="/practice">
                  Start practice
                </Link>
              )
            }
          />
        )}
      </div>
    </>
  )
}
