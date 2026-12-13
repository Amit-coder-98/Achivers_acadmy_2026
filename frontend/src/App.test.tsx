import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import { store, discardDraft, setSession } from './store'
import { subjects } from './data/catalog'

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }))
vi.mock('./services/api', () => ({ api: mocks, errorMessage: (error: Error) => error.message }))
const student = {
  id: 'S1',
  name: 'Connected Student',
  username: 'student.demo',
  role: 'student',
  status: 'Active',
  mustChangePassword: false,
}
const teacher = {
  ...student,
  id: 'T1',
  name: 'Connected Teacher',
  username: 'teacher',
  role: 'admin',
}
const studentData = {
  subjects: subjects.map((subject) => ({ ...subject, progress: 0, questionCount: 4 })),
  tests: [],
  history: [],
  subscription: { active: true, status: 'Active', starts: '2026-11-01', expires: '2027-12-31' },
  activeAttempt: null,
  weeklyActivity: [{ day: 'Mon', questions: 0 }],
  stats: { completed: 0, average: 0, practiced: 0 },
  demo: true,
}
const adminData = {
  students: [],
  payments: [],
  questions: [],
  tests: [],
  audit: [],
  subjectPerformance: [],
}
function mount(path: string) {
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </Provider>,
  )
}
describe('authenticated application routing', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    store.dispatch(discardDraft())
    store.dispatch(setSession(null))
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
        unobserve() {}
      },
    )
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })
  it('loads the student dashboard from the authenticated API with empty history handled correctly', async () => {
    mocks.get.mockImplementation(async (url: string) => ({
      data: url === '/auth/me' ? student : url === '/health' ? { demoEnabled: true } : studentData,
    }))
    mount('/')
    await screen.findByRole('heading', { name: 'Welcome back, Connected.' }, { timeout: 15000 })
    expect(screen.getByText('0.0%')).toBeInTheDocument()
    expect(screen.queryByText('NaN%')).not.toBeInTheDocument()
    expect(screen.queryByRole('status', { name: 'Testing preview' })).not.toBeInTheDocument()
  })
  it('clearly labels the separate testing preview when enabled by the API', async () => {
    mocks.get.mockImplementation(async (url: string) => {
      if (url === '/health') return { data: { demoEnabled: true, qaPreview: true } }
      if (url === '/auth/me') throw new Error('Signed out')
      return { data: studentData }
    })
    mount('/login')
    const notice = await screen.findByRole('status', { name: 'Testing preview' })
    expect(notice).toHaveTextContent('Test results are saved separately.')
    expect(screen.queryByRole('button', { name: 'Use student demo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Use teacher demo' })).not.toBeInTheDocument()
    expect(await screen.findByRole('textbox', { name: 'Username' })).toHaveValue('')
  })
  it('redirects a student away from teacher routes before any teacher data is requested', async () => {
    mocks.get.mockImplementation(async (url: string) => ({
      data: url === '/auth/me' ? student : url === '/health' ? { demoEnabled: true } : studentData,
    }))
    mount('/admin/students')
    await screen.findByRole('heading', { name: 'Welcome back, Connected.' }, { timeout: 15000 })
    expect(mocks.get.mock.calls.some(([url]) => String(url).startsWith('/admin/'))).toBe(false)
  })
  it('loads teacher records for an authenticated teacher', async () => {
    mocks.get.mockImplementation(async (url: string) => ({
      data: url === '/auth/me' ? teacher : url === '/health' ? { demoEnabled: true } : adminData,
    }))
    mount('/admin/students')
    await screen.findByRole('heading', { name: 'Students' }, { timeout: 15000 })
    expect(screen.getByText('No students match this search')).toBeInTheDocument()
  })
  it('requires a temporary password change before loading private course data', async () => {
    mocks.get.mockImplementation(async (url: string) => ({
      data: url === '/auth/me' ? { ...student, mustChangePassword: true } : { demoEnabled: true },
    }))
    mount('/')
    await screen.findByRole('heading', { name: 'Make this account your own.' })
    expect(mocks.get.mock.calls.some(([url]) => url === '/student/dashboard')).toBe(false)
  })
})
