import { afterEach, beforeEach, describe, expect, inject, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { lazy, Suspense } from 'react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import PageBoundary from './components/PageBoundary'
import { createRouteFixtures, fixtureAttempt } from './test/fixtures'
import { discardDraft, setSession, store } from './store'

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }))
vi.mock('./services/api', () => ({ api: mocks, errorMessage: (error: Error) => error.message }))
declare module 'vitest' {
  export interface ProvidedContext {
    routeFixtures: ReturnType<typeof createRouteFixtures> | null
  }
}
const original = inject('routeFixtures') ?? createRouteFixtures()
let fixtures = structuredClone(original)
let role: 'student' | 'admin' | null = 'student'

function mount(path: string) {
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </Provider>,
  )
}

beforeEach(() => {
  fixtures = structuredClone(original)
  role = 'student'
  vi.clearAllMocks()
  localStorage.clear()
  store.dispatch(discardDraft())
  store.dispatch(setSession(null))
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 900,
    height: 300,
    top: 0,
    bottom: 300,
    left: 0,
    right: 900,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      callback: ResizeObserverCallback
      constructor(callback: ResizeObserverCallback) {
        this.callback = callback
      }
      observe(target: Element) {
        this.callback(
          [{ target, contentRect: target.getBoundingClientRect() } as ResizeObserverEntry],
          this as unknown as ResizeObserver,
        )
      }
      unobserve() {}
      disconnect() {}
    },
  )
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
  mocks.get.mockImplementation(async (url: string) => {
    if (url === '/health') return { data: { demoEnabled: true } }
    if (url === '/auth/me') {
      if (!role) throw new Error('Signed out')
      return { data: role === 'student' ? fixtures.studentUser : fixtures.teacherUser }
    }
    if (url === '/student/dashboard') return { data: fixtures.student }
    if (url === '/admin/bootstrap') return { data: fixtures.admin }
    if (url === '/attempts/active' || url === '/attempts/route-attempt')
      return { data: fixtureAttempt(fixtures) }
    if (url.endsWith('/result')) return { data: fixtures.result }
    if (url.endsWith('/review')) return { data: fixtures.review }
    if (/\/admin\/students\/.+\/attempts$/.test(url)) return { data: fixtures.student.history }
    throw new Error(`Unexpected page request: ${url}`)
  })
  mocks.post.mockResolvedValue({ data: {} })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('all populated student and teacher pages', () => {
  const cases: [string, string | RegExp, 'student' | 'admin' | null][] = [
    ['/', `Welcome back, ${original.studentUser.name.split(' ')[0]}.`, 'student'],
    ['/practice', 'Subject practice', 'student'],
    ['/mock-tests', 'Mock tests', 'student'],
    ['/practice/pol', original.student.tests.find((test) => test.id === 'pol')!.title, 'student'],
    ['/performance', 'My performance', 'student'],
    ['/history', 'Attempt history', 'student'],
    ['/profile', 'Account settings', 'student'],
    [`/results/${original.result.id}`, 'Test result', 'student'],
    ['/admin', 'Academy overview', 'admin'],
    ['/admin/students', 'Students', 'admin'],
    ['/admin/subscriptions', 'Subscriptions', 'admin'],
    ['/admin/payments', 'Payments', 'admin'],
    ['/admin/questions', 'Question bank', 'admin'],
    ['/admin/tests', 'Test management', 'admin'],
    ['/admin/reports', 'Reports & analytics', 'admin'],
    ['/admin/audit', 'Activity log', 'admin'],
    ['/admin/settings', 'Account settings', 'admin'],
    [`/admin/results/${original.result.id}`, 'Test result', 'admin'],
    ['/login', 'Welcome back.', null],
    ['/welcome', /Prepare with purpose\.\s*Practice with confidence\./, null],
    ['/privacy', 'Privacy policy', null],
    ['/terms', 'Terms of use', null],
    ['/not-a-page', 'A little off the learning path.', null],
  ]
  it.each(cases)('loads %s without a blank screen', async (path, title, accountRole) => {
    role = accountRole
    mount(path)
    await screen.findByRole('heading', { name: title }, { timeout: 15000 })
    expect(screen.queryByText('This page couldn’t load')).not.toBeInTheDocument()
    if (path === '/performance')
      await waitFor(() => expect(document.querySelector('.recharts-surface')).toBeInTheDocument())
  })
  it('loads the exam route with saved attempt data', async () => {
    mount('/exam/pol')
    await screen.findByRole('heading', { name: fixtureAttempt(fixtures).questions[0].question }, { timeout: 15000 })
    expect(screen.getAllByRole('radio')).toHaveLength(4)
  })
  it('loads the first-login password page directly', async () => {
    fixtures.studentUser.mustChangePassword = true
    mount('/change-password')
    await screen.findByRole('heading', { name: 'Make this account your own.' })
  })
  it('navigates between student pages from the top navbar', async () => {
    const user = userEvent.setup()
    mount('/')
    await screen.findByRole('heading', {
      name: `Welcome back, ${fixtures.studentUser.name.split(' ')[0]}.`,
    })
    for (const [link, heading] of [
      ['Performance', 'My performance'],
      ['History', 'Attempt history'],
      ['Subjects', 'Subject practice'],
      ['Mock tests', 'Mock tests'],
      ['Settings', 'Account settings'],
    ]) {
      await user.click(
        within(screen.getByRole('navigation', { name: 'Main navigation' })).getByRole('link', {
          name: link,
        }),
      )
      await screen.findByRole('heading', { name: heading })
    }
  })
})

describe('refresh and empty states', () => {
  it.each(['/performance', '/history'])('shows usable empty content on %s', async (path) => {
    fixtures.student.history = []
    mount(path)
    await screen.findByRole('heading', {
      name: path === '/performance' ? 'My performance' : 'Attempt history',
    })
    expect(screen.queryByText('NaN%')).not.toBeInTheDocument()
    if (path === '/history') expect(screen.getByText('No completed tests yet')).toBeInTheDocument()
  })
  it('refreshes performance in place with visible pending and completion states', async () => {
    const user = userEvent.setup()
    mount('/performance')
    await screen.findByRole('heading', { name: 'My performance' })
    const next = structuredClone(fixtures.student)
    next.history.push({ ...next.history[0], id: 'new-server-result' })
    let complete: (value: unknown) => void = () => {}
    mocks.get.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = resolve
        }),
    )
    await user.click(screen.getByRole('button', { name: 'Refresh academy records' }))
    expect(screen.getByRole('button', { name: 'Refresh academy records' })).toHaveAttribute(
      'aria-busy',
      'true',
    )
    expect(screen.getByText('Refreshing…')).toBeInTheDocument()
    complete({ data: next })
    await screen.findByText('Academy records updated.')
    const metric = screen.getByText('Tests completed').closest('.stat-card')!
    expect(within(metric as HTMLElement).getByText(String(next.history.length))).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'My performance' })).toBeInTheDocument()
  })
  it('keeps the page usable and reports failed refresh requests', async () => {
    const user = userEvent.setup()
    mount('/history')
    await screen.findByRole('heading', { name: 'Attempt history' })
    mocks.get.mockRejectedValueOnce(new Error('Connection unavailable'))
    await user.click(screen.getByRole('button', { name: 'Refresh academy records' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Connection unavailable')
    expect(screen.getByRole('heading', { name: 'Attempt history' })).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Refresh academy records' })).toBeEnabled(),
    )
  })
  it('filters history without losing navigation or results', async () => {
    const user = userEvent.setup()
    mount('/history')
    await screen.findByRole('heading', { name: 'Attempt history' })
    await user.type(screen.getByRole('textbox', { name: 'Search test history' }), 'no-such-test')
    await screen.findByText('No attempts match your search')
    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(screen.getAllByRole('link', { name: 'View result' }).length).toBeGreaterThan(0)
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Filter by test type' }),
      'practice',
    )
    expect(screen.getAllByRole('link', { name: 'View result' }).length).toBeGreaterThan(0)
  })
  it('refreshes result details and an open answer review along with academy records', async () => {
    const user = userEvent.setup()
    mount(`/results/${fixtures.result.id}`)
    await screen.findByRole('heading', { name: 'Test result' })
    await user.click(screen.getByRole('button', { name: 'Review my answers' }))
    await screen.findAllByText(fixtures.review[0].explanation)
    fixtures.result = { ...fixtures.result, score: fixtures.result.score + 1 }
    fixtures.review[0].explanation = 'Refreshed explanation from academy records.'
    await user.click(screen.getByRole('button', { name: 'Refresh academy records' }))
    await screen.findByText('Refreshed explanation from academy records.')
    expect(document.querySelector('.result-score')).toHaveTextContent(String(fixtures.result.score))
  })
  it.each(['/history', '/admin/students', '/admin/questions'])(
    'keeps paginated records visible after refresh on %s',
    async (path) => {
      const user = userEvent.setup()
      role = path.startsWith('/admin') ? 'admin' : 'student'
      if (path === '/history')
        fixtures.student.history = Array.from({ length: 10 }, (_, index) => ({
          ...fixtures.student.history[0],
          id: `page-result-${index}`,
        }))
      if (path === '/admin/students')
        fixtures.admin.students = Array.from({ length: 10 }, (_, index) => ({
          ...fixtures.admin.students[0],
          id: `page-student-${index}`,
        }))
      if (path === '/admin/questions')
        fixtures.admin.questions = Array.from({ length: 10 }, (_, index) => ({
          ...fixtures.admin.questions.find((question) => !question.archived)!,
          id: `page-question-${index}`,
        }))
      mount(path)
      await screen.findByRole('heading', {
        name:
          path === '/history'
            ? 'Attempt history'
            : path.endsWith('students')
              ? 'Students'
              : 'Question bank',
      })
      await user.click(screen.getByRole('button', { name: 'Next' }))
      if (path === '/history') fixtures.student.history = fixtures.student.history.slice(0, 1)
      if (path === '/admin/students') fixtures.admin.students = fixtures.admin.students.slice(0, 1)
      if (path === '/admin/questions')
        fixtures.admin.questions = fixtures.admin.questions.slice(0, 1)
      await user.click(screen.getByRole('button', { name: 'Refresh academy records' }))
      await screen.findByText('Academy records updated.')
      await waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(1))
    },
  )
  it('distinguishes unique bank questions from published test slots and excludes previous versions', async () => {
    role = 'admin'
    fixtures.admin.questions = Array.from({ length: 993 }, (_, index) => ({
      ...fixtures.admin.questions[0],
      id: `bank-question-${index}`,
      reviewed: true,
      archived: false,
    }))
    const published = Array.from({ length: 10 }, (_, index) => ({
      ...fixtures.admin.tests[0],
      id: `published-paper-${index}`,
      status: 'PUBLISHED' as const,
      questionCount: 100,
      questionIds: Array.from({ length: 100 }, (_, slot) => `bank-question-${(index * 100 + slot) % 993}`),
    }))
    fixtures.admin.tests = [
      ...published,
      { ...published[0], id: 'previous-paper', superseded: true },
      { ...published[0], id: 'draft-paper', status: 'DRAFT' },
    ]
    mount('/admin/questions')
    expect(await screen.findByText('1,000 published test questions')).toBeInTheDocument()
    expect(screen.getByText(/across 10 papers/)).toBeInTheDocument()
    expect(screen.getByText('Unique questions').closest('.metric-card')).toHaveTextContent('993')
  })
  it('opens question preview and test configuration without losing the teacher workspace', async () => {
    const user = userEvent.setup()
    role = 'admin'
    mount('/admin/questions')
    await screen.findByRole('heading', { name: 'Question bank' })
    await user.click(
      screen.getByRole('button', { name: `Preview question ${fixtures.admin.questions.find((question) => !question.archived)!.id}` }),
    )
    await screen.findByRole('heading', { name: 'Question preview' })
    await user.click(screen.getByRole('button', { name: 'Close dialog' }))
    await user.click(
      within(screen.getByRole('navigation', { name: 'Main navigation' })).getByRole('link', {
        name: 'Tests',
      }),
    )
    await screen.findByRole('heading', { name: 'Test management' })
    await user.click(screen.getAllByRole('button', { name: 'Configure' })[0])
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getAllByRole('checkbox').length).toBeGreaterThan(0)
  })
})

it('shows page recovery actions when a lazy page fails instead of rendering blank', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const BrokenPage = lazy(async () => {
    throw new Error('Failed to fetch dynamically imported module')
  })
  render(
    <PageBoundary>
      <Suspense fallback={<p>Loading page</p>}>
        <BrokenPage />
      </Suspense>
    </PageBoundary>,
  )
  expect(await screen.findByRole('alert')).toHaveTextContent('This page couldn’t load')
  expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Return to workspace' })).toHaveAttribute('href', '/')
})
