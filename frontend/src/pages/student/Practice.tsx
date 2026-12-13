import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  BookOpen,
  ChevronLeft,
  Clock3,
  FileText,
  Layers3,
  Play,
  ShieldCheck,
  Trophy,
} from 'lucide-react'
import { Badge, EmptyState, Modal, PageTitle, Rules, SubjectIcon } from '../../components/ui'
import { hydrateAttempt, useAppDispatch, useAppSelector } from '../../store'
import { useAcademy } from '../../store/AcademyContext'
import { api, errorMessage } from '../../services/api'
import { SearchBox } from '../../layouts/PortalLayout'
import { SubjectCard } from './Dashboard'
import { StudyIllustration } from '../../components/visuals'

export default function Practice({ mock = false }: { mock?: boolean }) {
  const { student } = useAcademy()
  const { subjects, tests } = student!
  const [search, setSearch] = useState('')
  const [showSyllabus, setShowSyllabus] = useState(false)
  const filtered = subjects.filter((subject) =>
    `${subject.name} ${subject.shortName} ${subject.description}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  )
  return (
    <>
      <PageTitle
        eyebrow="YOUR PRACTICE LIBRARY"
        title={mock ? 'Mock tests' : 'Subject practice'}
        action={
          !mock && (
            <button className="button button-outline" onClick={() => setShowSyllabus(true)}>
              <Layers3 size={17} />
              Explore the syllabus
            </button>
          )
        }
      />
      {mock ? (
        <>
          <div className="mock-intro">
            <div>
              <Badge tone="amber">MPSC STAFF NURSE · PRELIMS</Badge>
              <h2>Your exam rehearsal.</h2>
              <p>Practice all eight subjects in one timed session.</p>
            </div>
            <StudyIllustration />
          </div>
          <div className="large-mock-grid">
            {tests
              .filter((test) => test.type === 'mock')
              .map((test, index) => (
                <article className="large-mock-card" key={test.id}>
                  <div className="flex-between">
                    <span className="mock-emblem">
                      <Trophy size={29} strokeWidth={1.5} />
                    </span>
                    <Badge tone={index ? 'amber' : 'blue'}>
                      {test.demo ? 'Sample test' : 'Published'}
                    </Badge>
                  </div>
                  <h2>{test.title}</h2>
                  <div className="mock-card-meta">
                    <span>
                      <FileText size={16} />
                      {test.questionCount} questions
                    </span>
                    <span>
                      <Clock3 size={16} />
                      {Math.round((test.durationSeconds || 3600) / 60)} min
                    </span>
                  </div>
                  <div className="mock-scoring-chips">
                    <span>+1 correct</span>
                    <span>−0.25 incorrect</span>
                  </div>
                  <Link className="button button-primary" to={`/practice/${test.id}`}>
                    <Play size={15} />
                    View test
                  </Link>
                </article>
              ))}
          </div>
          <div className="notice">
            <ShieldCheck size={22} />
            <p>Answers and explanations unlock after submission.</p>
          </div>
        </>
      ) : (
        <>
          <div className="filter-toolbar">
            <span>
              <strong>{subjects.length} subjects</strong>
            </span>
            <SearchBox value={search} onChange={setSearch} placeholder="Find a subject…" />
          </div>
          {filtered.length ? (
            <div className="subject-grid practice-subject-grid">
              {filtered.map((subject) => (
                <SubjectCard key={subject.code} subject={subject} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No subjects found"
              description="Try a subject name such as History, Geography, or Science."
              action={
                <button className="button button-outline" onClick={() => setSearch('')}>
                  Clear search
                </button>
              }
            />
          )}
          <div className="notice">
            <BookOpen size={21} />
            <p>
              {tests.some((test) => test.demo)
                ? 'Sample questions available. The full question bank is being reviewed.'
                : 'Choose a subject to view its available test.'}
            </p>
          </div>
        </>
      )}
      {showSyllabus && (
        <Modal
          title="Prelims syllabus"
          description="Explore the topics in each subject."
          onClose={() => setShowSyllabus(false)}
          wide
        >
          <div className="syllabus-grid">
            {subjects.map((subject) => (
              <div key={subject.code}>
                <SubjectIcon name={subject.icon} color={subject.color} size={18} />
                <h3>{subject.name}</h3>
                <ul>
                  {subject.topics.map((topic) => (
                    <li key={topic}>{topic}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </>
  )
}

export function TestInstructions() {
  const { student, refresh } = useAcademy()
  const { subjects, tests } = student!
  const { testId = '' } = useParams()
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const draft = useAppSelector((state) => state.exam.draft) || student!.activeAttempt
  const [agreed, setAgreed] = useState(false)
  const [showExisting, setShowExisting] = useState(false)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const test = tests.find((item) => item.id === testId)
  const subject = subjects.find((item) => item.code === test?.subject)
  if (!test)
    return (
      <EmptyState
        title="This test is unavailable"
        description="Choose one of the available subject tests or mock tests."
        action={
          <Link className="button button-primary" to="/practice">
            Browse subjects
          </Link>
        }
      />
    )
  const begin = async () => {
    if (draft && draft.testId !== testId) {
      setShowExisting(true)
      return
    }
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post(`/tests/${testId}/start`)
      dispatch(hydrateAttempt(data))
      await refresh()
      navigate(`/exam/${testId}`)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="instructions-page">
      <Link className="back-link" to={test.type === 'mock' ? '/mock-tests' : '/practice'}>
        <ChevronLeft size={17} />
        Back to {test.type === 'mock' ? 'mock tests' : 'subjects'}
      </Link>
      <div className="instructions-header">
        <SubjectIcon name={subject?.icon || 'trophy'} color={subject?.color || 'blue'} size={30} />
        <Badge tone="blue">{test.type === 'mock' ? 'MIXED MOCK TEST' : 'SUBJECT PRACTICE'}</Badge>
        <h1>{test.title}</h1>
      </div>
      <Rules
        questionCount={test.questionCount}
        durationMinutes={Math.round((test.durationSeconds || 3600) / 60)}
      />
      <div className="instructions-body panel">
        <h2>Before you begin</h2>
        <ol className="instruction-list">
          <li>
            <span>01</span>
            <div>
              <strong>Choose one answer</strong>
              <p>Change your selection any time before submitting.</p>
            </div>
          </li>
          <li>
            <span>02</span>
            <div>
              <strong>Keep an eye on time</strong>
              <p>The timer continues if you leave. Return before the deadline.</p>
            </div>
          </li>
          <li>
            <span>03</span>
            <div>
              <strong>Skip or mark for review</strong>
              <p>Use the question palette to revisit answers. Skipped questions score zero.</p>
            </div>
          </li>
          <li>
            <span>04</span>
            <div>
              <strong>Review your result</strong>
              <p>Your test ends at the deadline. Explanations unlock after submission.</p>
            </div>
          </li>
        </ol>
        <div className="notice notice-amber">
          <AlertCircle size={21} />
          <p>
            {test.demo && <strong>Sample test. </strong>}If you go offline, reconnect before the
            deadline to save pending answers.
          </p>
        </div>
        <label className="agreement">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(event) => setAgreed(event.target.checked)}
          />
          <span>I’ve read the instructions and I’m ready to practice.</span>
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {!student!.subscription.active && (
          <div className="notice notice-amber">
            Your subscription is {student!.subscription.status.toLowerCase()}. Contact your teacher
            to start a new test.
          </div>
        )}
        <button
          className="button button-primary button-large"
          disabled={!agreed || busy || !student!.subscription.active}
          onClick={() => void begin()}
        >
          <Play size={16} />
          {busy
            ? 'Preparing test…'
            : draft?.testId === testId
              ? 'Resume my test'
              : 'Begin practice test'}
        </button>
      </div>
      {showExisting && (
        <Modal
          title="One test at a time."
          description="You already have a practice session in progress. Finish it before starting another test."
          onClose={() => setShowExisting(false)}
        >
          <div className="modal-actions">
            <button className="button button-outline" onClick={() => setShowExisting(false)}>
              Keep browsing
            </button>
            <Link className="button button-primary" to={`/exam/${draft?.testId}`}>
              Resume existing test
            </Link>
          </div>
        </Modal>
      )}
    </div>
  )
}
