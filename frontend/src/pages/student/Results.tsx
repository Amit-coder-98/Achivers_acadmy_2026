import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Check,
  ChevronLeft,
  Clock3,
  Download,
  Flag,
  RotateCcw,
  Target,
  Trophy,
  X,
} from 'lucide-react'
import { Badge, EmptyState, PageTitle, Progress, SubjectIcon } from '../../components/ui'
import { useAcademy, type ManagedQuestion } from '../../store/AcademyContext'
import { api, errorMessage } from '../../services/api'
import { clock, downloadCsv, formatDate } from '../../utils/format'
import type { AttemptResult } from '../../types'

export default function Results() {
  const { attemptId } = useParams(),
    { student, user, refreshVersion } = useAcademy()
  const [result, setResult] = useState<AttemptResult | null>(null),
    [review, setReview] = useState(false),
    [filter, setFilter] = useState('all')
  const [questions, setQuestions] = useState<
    (ManagedQuestion & { selected: number | null })[] | null
  >(null)
  const [error, setError] = useState(''),
    [reviewError, setReviewError] = useState('')
  useEffect(() => {
    setResult(null)
    setReview(false)
    setQuestions(null)
  }, [attemptId])
  useEffect(() => {
    let active = true
    setError('')
    api
      .get(`/attempts/${attemptId}/result`)
      .then((response) => {
        if (active) setResult(response.data)
      })
      .catch((failure) => {
        if (active) setError(errorMessage(failure))
      })
    return () => {
      active = false
    }
  }, [attemptId, refreshVersion])
  const loadReview = () => {
    setReviewError('')
    api
      .get(`/attempts/${attemptId}/review`)
      .then((response) => setQuestions(response.data))
      .catch((failure) => setReviewError(errorMessage(failure)))
  }
  useEffect(() => {
    if (review) loadReview()
  }, [review, attemptId, refreshVersion])
  if (error)
    return (
      <EmptyState
        title="This result is unavailable"
        description={error}
        action={
          <Link
            className="button button-primary"
            to={user?.role === 'admin' ? '/admin/students' : '/history'}
          >
            Return to records
          </Link>
        }
      />
    )
  if (!result)
    return (
      <div className="loading-screen" role="status">
        <span className="loading-ring" />
        Loading your result…
      </div>
    )
  const visible = (questions || []).filter(
    (question) =>
      filter === 'all' ||
      (filter === 'skipped'
        ? question.selected === null
        : filter === 'correct'
          ? question.selected === question.answer
          : question.selected !== null && question.selected !== question.answer),
  )
  const download = () =>
    downloadCsv('achivers-academy-result.csv', [
      [
        'Test',
        'Completed',
        'Score',
        'Total',
        'Correct',
        'Incorrect',
        'Skipped',
        'Accuracy',
        'Time seconds',
      ],
      [
        result.title,
        result.completedAt,
        result.score,
        result.total,
        result.correct,
        result.incorrect,
        result.skipped,
        result.accuracy,
        result.seconds,
      ],
    ])
  return (
    <>
      <Link to={user?.role === 'admin' ? '/admin/students' : '/history'} className="back-link">
        <ChevronLeft size={17} />
        Back to {user?.role === 'admin' ? 'student records' : 'attempt history'}
      </Link>
      <PageTitle
        eyebrow="PRACTICE COMPLETE"
        title="Test result"
        description={`${result.title} · Completed ${formatDate(result.completedAt)}`}
        action={
          <button className="button button-outline" onClick={download}>
            <Download size={16} />
            Download result
          </button>
        }
      />
      <div className="result-overview">
        <section className="score-card">
          <span className="score-icon">
            <Trophy size={29} strokeWidth={1.5} />
          </span>
          <span className="eyebrow">YOUR SCORE</span>
          <div className="result-score">
            {result.score}
            <span>/ {result.total}</span>
          </div>
          <Badge tone="blue">{result.demo ? 'Sample test' : 'Completed'}</Badge>
        </section>
        <section className="result-details panel">
          <div className="result-stat-grid">
            {[
              {
                count: result.correct,
                label: 'Correct answers',
                marks: `+${result.correct.toFixed(2)} marks`,
                Icon: Check,
                tone: 'green',
              },
              {
                count: result.incorrect,
                label: 'Incorrect answers',
                marks: `−${(result.incorrect * 0.25).toFixed(2)} marks`,
                Icon: X,
                tone: 'rose',
              },
              {
                count: result.skipped,
                label: 'Unanswered',
                marks: '0 marks',
                Icon: Flag,
                tone: 'amber',
              },
            ].map((item) => (
              <div key={item.label}>
                <span className={`result-dot tone-${item.tone}`}>
                  <item.Icon size={18} />
                </span>
                <strong>{item.count}</strong>
                <span>{item.label}</span>
                <small>{item.marks}</small>
              </div>
            ))}
          </div>
          <div className="result-secondary-stats">
            <span>
              <Target size={18} />
              Accuracy<strong>{result.accuracy}%</strong>
            </span>
            <span>
              <Clock3 size={18} />
              Time taken<strong>{clock(result.seconds)}</strong>
            </span>
          </div>
        </section>
      </div>
      <div className="result-actions">
        <button className="button button-primary" onClick={() => setReview(!review)}>
          {review ? 'Hide answer review' : 'Review my answers'}
        </button>
        {user?.role === 'student' && (
          <Link className="button button-outline" to={`/practice/${result.testId}`}>
            <RotateCcw size={16} />
            Practice again
          </Link>
        )}
      </div>
      {(result.breakdown?.length || 0) > 1 && (
        <section className="panel subject-breakdown">
          <h2>Your subject breakdown</h2>
          {result.breakdown!.map((row) => {
            const subject = student?.subjects.find((item) => item.code === row.subject)
            return (
              <div className="subject-performance-row" key={row.subject}>
                <SubjectIcon name={subject?.icon || 'book'} color={subject?.color} size={18} />
                <span>{subject?.shortName || row.subject}</span>
                <Progress value={row.total ? (row.correct / row.total) * 100 : 0} />
                <strong>
                  {row.correct} / {row.total}
                </strong>
              </div>
            )
          })}
        </section>
      )}
      {review && (
        <section className="review-section">
          <div className="section-heading">
            <div>
              <h2>Learn a little more from every answer</h2>
              <p>Understand the why, and make your next attempt count.</p>
            </div>
          </div>
          {reviewError ? (
            <div className="notice notice-amber" role="alert">
              <p>{reviewError}</p>
              <button className="button button-outline" onClick={loadReview}>
                Retry
              </button>
            </div>
          ) : !questions ? (
            <p role="status">Loading your answer review…</p>
          ) : (
            <>
              <div className="filter-tabs" aria-label="Filter answer review">
                {[
                  ['all', 'All questions'],
                  ['correct', 'Correct'],
                  ['incorrect', 'Incorrect'],
                  ['skipped', 'Skipped'],
                ].map(([value, label]) => (
                  <button
                    className={filter === value ? 'active' : ''}
                    onClick={() => setFilter(value)}
                    key={value}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {visible.length === 0 && (
                <EmptyState
                  title="No questions in this category"
                  description="Choose another filter to explore the rest of your answers."
                />
              )}
              {visible.map((question) => (
                <article className="review-card panel" key={question.id}>
                  <div className="flex-between">
                    <span className="eyebrow">
                      QUESTION {questions.indexOf(question) + 1} · {question.topic}
                    </span>
                    <Badge
                      tone={
                        question.selected === null
                          ? 'amber'
                          : question.selected === question.answer
                            ? 'green'
                            : 'rose'
                      }
                    >
                      {question.selected === null
                        ? 'Skipped'
                        : question.selected === question.answer
                          ? 'Correct'
                          : 'Incorrect'}
                    </Badge>
                  </div>
                  <h3>{question.question}</h3>
                  <div className="review-options">
                    {question.options.map((option, index) => (
                      <div
                        className={`${index === question.answer ? 'review-correct' : ''} ${question.selected === index && index !== question.answer ? 'review-incorrect' : ''}`}
                        key={option}
                      >
                        <span>{String.fromCharCode(65 + index)}</span>
                        {option}
                        {index === question.answer ? (
                          <Check size={17} />
                        ) : question.selected === index ? (
                          <X size={17} />
                        ) : null}
                        {question.selected === index && <small>Your answer</small>}
                      </div>
                    ))}
                  </div>
                  <div className="explanation">
                    <strong>Explanation</strong>
                    <p>{question.explanation}</p>
                    <small>Source: {question.source}</small>
                  </div>
                </article>
              ))}
            </>
          )}
        </section>
      )}
    </>
  )
}
