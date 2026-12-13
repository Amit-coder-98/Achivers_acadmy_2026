import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '../../components/ui'
import Students from './Students'

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  get: vi.fn(),
  patch: vi.fn(),
  refresh: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('../../services/api', () => ({ api: mocks, errorMessage: (error: Error) => error.message }))
vi.mock('../../store/AdminData', () => ({
  useAdminData: () => ({
    students: [
      {
        id: 'ST1',
        name: 'Test Learner',
        username: 'learner',
        initials: 'TL',
        joined: '2026-11-01',
        expires: '2026-12-31',
        status: 'Active',
        attempts: 0,
        average: 0,
        color: 'blue',
      },
    ],
    refresh: mocks.refresh,
  }),
}))
describe('connected student enrollment', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '')
    }
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open')
    }
    mocks.get.mockResolvedValue({ data: [] })
  })
  afterEach(cleanup)
  it('creates a student with the chosen password and copies a complete sign-in message', async () => {
    mocks.post.mockResolvedValue({
      data: { student: { username: 'new.learner' }, temporaryPassword: 'Student custom@2026' },
    })
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ToastProvider>
          <Students />
        </ToastProvider>
      </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', { name: 'Enroll a student' }))
    const dialog = within(screen.getByRole('dialog'))
    await user.type(dialog.getByLabelText('Full name'), 'New Learner')
    await user.type(dialog.getByLabelText('Username'), 'new.learner')
    await user.type(dialog.getByLabelText('Initial password'), 'Student custom@2026')
    await user.type(dialog.getByLabelText('Fee collected (₹)'), '1500')
    await user.click(dialog.getByRole('checkbox', { name: /received and verified/ }))
    await user.click(dialog.getByRole('button', { name: 'Create student account' }))
    await screen.findByDisplayValue('Student custom@2026')
    expect(mocks.post).toHaveBeenCalledWith(
      '/admin/students',
      expect.objectContaining({
        name: 'New Learner',
        username: 'new.learner',
        password: 'Student custom@2026',
        amount: 1500,
        method: 'UPI',
        verified: true,
        operationId: expect.any(String),
      }),
    )
    expect(mocks.refresh).toHaveBeenCalled()
    const clipboard = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined)
    await user.click(screen.getByRole('button', { name: 'Copy sign-in details' }))
    expect(clipboard).toHaveBeenCalledWith(expect.stringContaining('Username: new.learner'))
    expect(clipboard).toHaveBeenCalledWith(expect.stringContaining('Password: Student custom@2026'))
    expect(clipboard).toHaveBeenCalledWith(expect.stringContaining(`Website: ${window.location.origin}/login`))
    expect(screen.getByText(/Copied. You can paste/)).toBeInTheDocument()
    clipboard.mockRejectedValue(new Error('Clipboard blocked'))
    await user.click(screen.getByRole('button', { name: 'Copy sign-in details' }))
    expect(screen.getByText(/Select and copy the message above/)).toBeInTheDocument()
  })
  it('shows a server-side username conflict without inventing a local account', async () => {
    mocks.post.mockRejectedValue(new Error('This username is already in use.'))
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ToastProvider>
          <Students />
        </ToastProvider>
      </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', { name: 'Enroll a student' }))
    const dialog = within(screen.getByRole('dialog'))
    await user.type(dialog.getByLabelText('Full name'), 'New Learner')
    await user.type(dialog.getByLabelText('Username'), 'learner')
    await user.type(dialog.getByLabelText('Initial password'), 'Student custom@2026')
    await user.type(dialog.getByLabelText('Fee collected (₹)'), '1500')
    await user.click(dialog.getByRole('checkbox', { name: /received and verified/ }))
    await user.click(dialog.getByRole('button', { name: 'Create student account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This username is already in use.')
    expect(mocks.refresh).not.toHaveBeenCalled()
  })
})
