import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { store, discardDraft, setSession } from '../../store'
import Exam from './Exam'
import Results from './Results'
import type { ServerAttempt } from '../../types'

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  refresh: vi.fn().mockResolvedValue(undefined),
  user: { id: 'student-1', name: 'Test Student', role: 'student' },
}))
vi.mock('../../services/api', () => ({
  api: mocks,
  errorMessage: (error: Error) => error.message || 'Connection unavailable',
}))
vi.mock('../../store/AcademyContext', () => ({
  useAcademy: () => ({
    user: mocks.user,
    student: {
      subjects: [{ code: 'POL', shortName: 'Indian Polity', icon: 'landmark', color: 'blue' }],
    },
    refresh: mocks.refresh,
  }),
}))
let attempt: ServerAttempt
const result = {
  id: 'attempt-1',
  testId: 'pol',
  title: 'Indian Polity',
  completedAt: '2026-11-28T12:00:00Z',
  score: 1,
  correct: 1,
  incorrect: 0,
  skipped: 1,
  total: 2,
  accuracy: 100,
  seconds: 15,
  questionIds: ['POL1', 'POL2'],
  answers: { POL1: 2 },
}
function mount() {
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/exam/pol']}>
        <Routes>
          <Route path="exam/:testId" element={<Exam />} />
          <Route path="results/:attemptId" element={<Results />} />
          <Route path="/" element={<p>Dashboard destination</p>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
}
describe('connected examination UI', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    store.dispatch(discardDraft())
    store.dispatch(
      setSession({
        id: 'student-1',
        name: 'Test Student',
        username: 'test',
        role: 'student',
        status: 'Active',
        mustChangePassword: false,
      }),
    )
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '')
    }
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open')
    }
    attempt = {
      id: 'attempt-1',
      testId: 'pol',
      title: 'Indian Polity',
      startedAt: Date.now(),
      deadline: Date.now() + 3600000,
      current: 0,
      revision: 0,
      answers: {},
      marked: [],
      visited: ['POL1'],
      status: 'IN_PROGRESS',
      serverNow: Date.now() / 1000,
      questions: [
        {
          id: 'POL1',
          subject: 'POL',
          topic: 'Fundamental Rights',
          question: 'Which part contains the Fundamental Rights?',
          options: ['Part I', 'Part II', 'Part III', 'Part IV'],
        },
        {
          id: 'POL2',
          subject: 'POL',
          topic: 'Parliament',
          question: 'Which is the lower house of Parliament?',
          options: ['Rajya Sabha', 'Lok Sabha', 'Gram Sabha', 'Vidhan Parishad'],
        },
      ],
    }
    mocks.get.mockImplementation(async (url: string) => ({
      data: url.endsWith('/result')
        ? result
        : url.endsWith('/review')
          ? [
              {
                ...attempt.questions[0],
                selected: 2,
                answer: 2,
                explanation: 'Part III contains the Fundamental Rights.',
                source: 'Test source',
              },
            ]
          : attempt,
    }))
    mocks.patch.mockImplementation(async (_url, payload) => {
      attempt = { ...attempt, ...payload, revision: attempt.revision + 1 }
      return {
        data: {
          id: attempt.id,
          revision: attempt.revision,
          status: attempt.status,
          serverNow: attempt.serverNow,
          deadline: attempt.deadline,
        },
      }
    })
    mocks.post.mockImplementation(async () => ({
      data: { ...attempt, status: 'COMPLETED', result },
    }))
  })
  afterEach(cleanup)
  it('navigates questions and sends selections, flags and revision to the server', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByRole('heading', { name: 'Which part contains the Fundamental Rights?' })
    await user.click(screen.getByRole('radio', { name: /Part III/ }))
    await user.click(screen.getByRole('button', { name: 'Mark for review' }))
    await user.click(screen.getByRole('button', { name: 'Save & next' }))
    await waitFor(() => expect(mocks.patch).toHaveBeenCalled())
    expect(mocks.patch.mock.calls[0][1]).toMatchObject({
      revision: 0,
      answers: { POL1: 2, POL2: null },
      marked: ['POL1'],
      current: 1,
    })
    await user.click(screen.getByRole('button', { name: 'Previous question' }))
    expect(screen.getByRole('radio', { name: /Part III/ })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Clear response' }))
    expect(store.getState().exam.draft!.answers.POL1).toBeUndefined()
  })
  it('submits once confirmed and fetches explanations only after result review is opened', async () => {
    const user = userEvent.setup()
    mount()
    await screen.findByRole('heading', { name: 'Which part contains the Fundamental Rights?' })
    expect(mocks.get.mock.calls.some(([url]) => String(url).endsWith('/review'))).toBe(false)
    await user.click(screen.getByRole('radio', { name: /Part III/ }))
    await user.click(screen.getByRole('button', { name: 'Submit test' }))
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Submit & see results' }),
    )
    await screen.findByText('Test result')
    expect(mocks.post).toHaveBeenCalledWith(
      '/attempts/attempt-1/submit',
      expect.objectContaining({ answers: { POL1: 2, POL2: null } }),
    )
    expect(store.getState().exam.draft).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Review my answers' }))
    await screen.findByText('Part III contains the Fundamental Rights.')
  })
  it('keeps pending answers and exposes a retry when a save fails', async () => {
    mocks.patch.mockRejectedValueOnce(new Error('Connection unavailable'))
    const user = userEvent.setup()
    mount()
    await screen.findByRole('heading', { name: 'Which part contains the Fundamental Rights?' })
    await user.click(screen.getByRole('radio', { name: /Part III/ }))
    await user.click(screen.getByRole('button', { name: 'Save & next' }))
    await screen.findByText('Connection unavailable')
    expect(store.getState().exam.draft!.answers.POL1).toBe(2)
    expect(localStorage.getItem('achivers-draft-student-1')).toContain('POL1')
    await user.click(screen.getByRole('button', { name: 'Retry save' }))
    await waitFor(() =>
      expect(store.getState().exam.savedVersion).toBe(store.getState().exam.editVersion),
    )
  })
  it('saves edits made during an earlier request before returning to the dashboard', async () => {
    let release: (value: unknown) => void = () => {}
    mocks.patch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve
        }),
    )
    const user = userEvent.setup()
    mount()
    await screen.findByRole('heading', { name: 'Which part contains the Fundamental Rights?' })
    await user.click(screen.getByRole('radio', { name: /Part III/ }))
    await user.click(screen.getByRole('button', { name: 'Save & next' }))
    await waitFor(() => expect(mocks.patch).toHaveBeenCalledTimes(1))
    await user.click(screen.getByRole('radio', { name: /Lok Sabha/ }))
    await user.click(screen.getByRole('button', { name: /Save.*exit/i }))
    await user.click(screen.getByRole('button', { name: 'Save & return to dashboard' }))
    expect(screen.queryByText('Dashboard destination')).not.toBeInTheDocument()
    await act(async () => {
      release({
        data: {
          id: attempt.id,
          revision: 1,
          status: 'IN_PROGRESS',
          serverNow: attempt.serverNow,
          deadline: attempt.deadline,
        },
      })
    })
    await screen.findByText('Dashboard destination')
    expect(mocks.patch).toHaveBeenCalledTimes(2)
    expect(mocks.patch.mock.calls[1][1]).toMatchObject({
      revision: 1,
      answers: { POL1: 2, POL2: 1 },
    })
    expect(store.getState().exam.savedVersion).toBe(store.getState().exam.editVersion)
  })
  it('stays in the exam when saving before exit fails', async () => {
    mocks.patch.mockRejectedValueOnce(new Error('Connection unavailable'))
    const user = userEvent.setup()
    mount()
    await screen.findByRole('heading', { name: 'Which part contains the Fundamental Rights?' })
    await user.click(screen.getByRole('radio', { name: /Part III/ }))
    await user.click(screen.getByRole('button', { name: /Save.*exit/i }))
    await user.click(screen.getByRole('button', { name: 'Save & return to dashboard' }))
    await screen.findByText('Connection unavailable')
    expect(screen.queryByText('Dashboard destination')).not.toBeInTheDocument()
    expect(store.getState().exam.draft!.answers.POL1).toBe(2)
    expect(store.getState().exam.savedVersion).not.toBe(store.getState().exam.editVersion)
  })
  it('opens results when the server completes an expired attempt during save and exit', async () => {
    mocks.patch.mockResolvedValueOnce({
      data: {
        id: attempt.id,
        revision: 0,
        status: 'COMPLETED',
        serverNow: attempt.serverNow,
        deadline: attempt.deadline,
        result,
      },
    })
    const user = userEvent.setup()
    mount()
    await screen.findByRole('heading', { name: 'Which part contains the Fundamental Rights?' })
    await user.click(screen.getByRole('radio', { name: /Part III/ }))
    await user.click(screen.getByRole('button', { name: /Save.*exit/i }))
    await user.click(screen.getByRole('button', { name: 'Save & return to dashboard' }))
    await screen.findByText('Test result')
    expect(screen.queryByText('Dashboard destination')).not.toBeInTheDocument()
    expect(store.getState().exam.draft).toBeNull()
  })
})
