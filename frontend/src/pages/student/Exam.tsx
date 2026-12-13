import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CloudOff,
  Flag,
  LayoutGrid,
  LogOut,
  ShieldCheck,
} from 'lucide-react'
import { Badge, Brand, EmptyState, Modal, Progress } from '../../components/ui'
import { useAcademy } from '../../store/AcademyContext'
import { answerQuestion, jumpQuestion, toggleMarked } from '../../store'
import { clock } from '../../utils/format'
import { useExamController } from '../../hooks/useExamController'

export default function Exam() {
  const {
    draft,
    loading,
    error,
    storageAvailable,
    conflict,
    syncStatus,
    remaining,
    submitting,
    submitOpen,
    setSubmitOpen,
    exitOpen,
    setExitOpen,
    paletteOpen,
    setPaletteOpen,
    dispatch,
    navigate,
    testId,
    save,
    submit,
    reloadSaved,
  } = useExamController()
  const { student } = useAcademy()
  const subjects = student!.subjects
  if (loading)
    return (
      <div className="loading-screen" role="status">
        <span className="loading-ring" />
        Restoring your saved test…
      </div>
    )
  if (!draft || draft.testId !== testId)
    return (
      <div className="exam-empty">
        <EmptyState
          title={draft ? 'Another test is in progress' : 'Ready when you are.'}
          description={error || 'Read the instructions before starting your practice session.'}
          action={
            <Link
              className="button button-primary"
              to={draft ? `/exam/${draft.testId}` : `/practice/${testId}`}
            >
              {draft ? 'Resume active test' : 'View instructions'}
            </Link>
          }
        />
      </div>
    )
  const questions = draft.questions
  const test = { title: draft.title }
  const index = Math.min(draft.current, questions.length - 1)
  const question = questions[index]
  const answer = draft.answers[question.id]
  const marked = draft.marked.includes(question.id)
  const answered = questions.filter((item) => draft.answers[item.id] !== undefined).length
  const unseen = questions.filter((item) => !draft.visited.includes(item.id)).length
  return (
    <div className="exam-shell">
      <header className="exam-header">
        <div className="exam-header-identity">
          <Link to="/" className="exam-brand">
            <Brand />
          </Link>
          <span className="exam-header-divider" />
          <div>
            <h1>{test.title}</h1>
            <p>
              MPSC Staff Nurse Prelims <span>·</span> {questions.length}{' '}
              {draft.demo ? 'sample ' : ''}questions
            </p>
          </div>
        </div>
        <div className="exam-header-actions">
          <span
            className={`exam-timer ${remaining < 300 ? 'timer-warning' : ''}`}
            aria-label={`${Math.floor(remaining / 60)} minutes ${remaining % 60} seconds remaining`}
          >
            <Clock3 size={20} />
            <span>
              <small>TIME REMAINING</small>
              <strong>{clock(remaining)}</strong>
            </span>
          </span>
          <button
            className="button button-primary"
            onClick={() => setSubmitOpen(true)}
            disabled={submitting}
          >
            Submit test
          </button>
        </div>
      </header>
      <main className="exam-workspace">
        <div className="exam-topline">
          <span>
            <span className="status-dot" />
            PRACTICE SESSION
          </span>
          <button className="text-link" onClick={() => setExitOpen(true)}>
            <LogOut size={15} />
            Save & exit
          </button>
        </div>
        <div className="exam-layout">
          <section className="question-area">
            <div className="exam-subject-tabs">
              {[...new Set(questions.map((item) => item.subject))].map((code) => (
                <button
                  className={question.subject === code ? 'active' : ''}
                  key={code}
                  onClick={() =>
                    dispatch(jumpQuestion(questions.findIndex((item) => item.subject === code)))
                  }
                >
                  {subjects.find((item) => item.code === code)?.shortName}
                </button>
              ))}
            </div>
            <article className="question-card">
              <div className="question-card-header">
                <div>
                  <Badge tone="blue">
                    Question {index + 1} of {questions.length}
                  </Badge>
                  <span>{question.topic}</span>
                </div>
                <button
                  className={`icon-button ${marked ? 'marked-button' : ''}`}
                  onClick={() => dispatch(toggleMarked(question.id))}
                  aria-label={marked ? 'Remove review flag' : 'Mark question for review'}
                  aria-pressed={marked}
                >
                  <Flag size={19} fill={marked ? 'currentColor' : 'none'} />
                </button>
              </div>
              <div className="question-body">
                <div className="marking-info">
                  <span>Single correct answer</span>
                  <span>
                    <b>+1.00</b>
                    <i />
                    −0.25
                  </span>
                </div>
                <h2 id="question-stem">{question.question}</h2>
                <p className="question-hint">Choose the most appropriate answer.</p>
                <fieldset
                  className="answer-options"
                  aria-labelledby="question-stem"
                  disabled={remaining === 0 || submitting || conflict}
                >
                  {question.options.map((option, optionIndex) => (
                    <label
                      key={`${question.id}-${optionIndex}`}
                      className={`answer-option ${answer === optionIndex ? 'selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name={`answer-${question.id}`}
                        value={optionIndex}
                        checked={answer === optionIndex}
                        onChange={() =>
                          dispatch(answerQuestion({ id: question.id, answer: optionIndex }))
                        }
                      />
                      <span className="option-letter">{String.fromCharCode(65 + optionIndex)}</span>
                      <span>{option}</span>
                      <span className="option-indicator">
                        {answer === optionIndex && <Check size={14} />}
                      </span>
                    </label>
                  ))}
                </fieldset>
              </div>
              <div className="question-actions">
                <div>
                  <button
                    className={`button button-review ${marked ? 'is-marked' : ''}`}
                    onClick={() => dispatch(toggleMarked(question.id))}
                  >
                    <Flag size={16} />
                    {marked ? 'Marked for review' : 'Mark for review'}
                  </button>
                  <button
                    className="button button-ghost"
                    disabled={answer === undefined || !remaining}
                    onClick={() => dispatch(answerQuestion({ id: question.id, answer: null }))}
                  >
                    Clear response
                  </button>
                </div>
                <button
                  className="button button-primary"
                  onClick={() => {
                    if (index < questions.length - 1) {
                      dispatch(jumpQuestion(index + 1))
                      void save()
                    } else setSubmitOpen(true)
                  }}
                >
                  {index < questions.length - 1 ? 'Save & next' : 'Finish practice'}
                </button>
              </div>
            </article>
            <div className="question-navigation">
              <button
                className="text-link"
                disabled={index === 0}
                onClick={() => dispatch(jumpQuestion(index - 1))}
              >
                <ChevronLeft size={16} />
                Previous question
              </button>
              <span>
                {index + 1} / {questions.length}
              </span>
              <button
                className="text-link"
                disabled={index === questions.length - 1}
                onClick={() => dispatch(jumpQuestion(index + 1))}
              >
                Next question
                <ChevronRight size={16} />
              </button>
            </div>
            <div className={`exam-save-note ${!storageAvailable ? 'save-error' : ''}`}>
              {storageAvailable ? <ShieldCheck size={16} /> : <CloudOff size={16} />}
              <span>
                {storageAvailable
                  ? syncStatus
                  : `${syncStatus}. Browser recovery is unavailable; keep this tab open.`}
              </span>
            </div>
          </section>
          <aside className={`exam-sidebar ${paletteOpen ? 'palette-expanded' : ''}`}>
            {error && (
              <div className="notice notice-amber" role="alert">
                <p>{error}</p>
                <button
                  className="button button-outline"
                  onClick={() => (conflict ? void reloadSaved() : void save())}
                >
                  {conflict ? 'Load saved version' : 'Retry save'}
                </button>
              </div>
            )}
            <button
              className="palette-mobile-toggle"
              onClick={() => setPaletteOpen(!paletteOpen)}
              aria-expanded={paletteOpen}
            >
              <LayoutGrid size={18} />
              Question palette
              <ChevronRight size={17} />
            </button>
            <div className="palette-content panel">
              <div className="section-heading compact">
                <h2>Question palette</h2>
                <LayoutGrid size={18} />
              </div>
              <p>Your test, at a glance.</p>
              <div className="palette-legend">
                <span>
                  <i className="legend-answered" />
                  Answered <b>{answered}</b>
                </span>
                <span>
                  <i className="legend-marked" />
                  For review <b>{draft.marked.length}</b>
                </span>
                <span>
                  <i className="legend-current" />
                  Current
                </span>
                <span>
                  <i />
                  Unvisited <b>{unseen}</b>
                </span>
              </div>
              <div className="question-palette">
                {questions.map((item, itemIndex) => (
                  <button
                    key={item.id}
                    className={`${draft.answers[item.id] !== undefined ? 'answered' : draft.visited.includes(item.id) ? 'visited' : ''} ${draft.marked.includes(item.id) ? 'marked' : ''} ${index === itemIndex ? 'current' : ''}`}
                    onClick={() => dispatch(jumpQuestion(itemIndex))}
                    aria-label={`Question ${itemIndex + 1}${draft.answers[item.id] !== undefined ? ', answered' : ''}${draft.marked.includes(item.id) ? ', marked for review' : ''}`}
                    aria-current={index === itemIndex ? 'step' : undefined}
                  >
                    {String(itemIndex + 1).padStart(2, '0')}
                    {draft.marked.includes(item.id) && <span />}
                  </button>
                ))}
              </div>
              <div className="palette-progress">
                <div className="flex-between">
                  <span>Your progress</span>
                  <strong>
                    {answered} / {questions.length}
                  </strong>
                </div>
                <Progress value={(answered / questions.length) * 100} />
                <small>Keep going. Every question is a step forward.</small>
              </div>
            </div>
            <div className="exam-tip">
              <span className="eyebrow">A GENTLE REMINDER</span>
              <p>
                You don’t have to know it all.
                <br />
                Start with what you know.
              </p>
              <span>Mark the rest. Come back with a fresh mind.</span>
            </div>
          </aside>
        </div>
      </main>
      <footer className="exam-footer">
        <span>
          Achivers Academy <span>·</span> Focused on your future.
        </span>
        <Badge>{draft.demo ? 'Development sample' : 'Connected exam'}</Badge>
      </footer>
      {submitOpen && (
        <Modal
          title="Ready to finish this chapter?"
          description="Take a moment to check your progress. You can review answers and explanations after submitting."
          onClose={() => {
            if (!submitting) setSubmitOpen(false)
          }}
        >
          <div className="submission-summary">
            <div>
              <strong>{answered}</strong>
              <span>Answered</span>
            </div>
            <div>
              <strong>{questions.length - answered}</strong>
              <span>Unanswered</span>
            </div>
            <div>
              <strong>{draft.marked.length}</strong>
              <span>For review</span>
            </div>
          </div>
          {answered < questions.length && (
            <div className="notice notice-amber">
              <AlertTriangle size={19} />
              <p>
                You have {questions.length - answered} unanswered questions. These will receive zero
                marks.
              </p>
            </div>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button
              className="button button-outline"
              disabled={submitting}
              onClick={() => setSubmitOpen(false)}
            >
              Keep practicing
            </button>
            <button
              className="button button-primary"
              disabled={submitting}
              onClick={() => void submit()}
            >
              {submitting ? 'Preparing results…' : 'Submit & see results'}
            </button>
          </div>
        </Modal>
      )}
      {exitOpen && (
        <Modal
          title="Pick up where you left off."
          description="Save your latest answers before leaving. The timer keeps running, so return before the original deadline."
          onClose={() => setExitOpen(false)}
        >
          <div className="modal-actions">
            <button className="button button-outline" onClick={() => setExitOpen(false)}>
              Stay in test
            </button>
            <button
              className="button button-primary"
              onClick={() =>
                void save().then((saved) => {
                  if (saved) navigate('/')
                })
              }
            >
              Save & return to dashboard
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
