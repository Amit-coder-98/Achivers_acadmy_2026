import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { api, errorMessage } from '../services/api'
import { clearRecovery, discardDraft, setResults, setSession, useAppDispatch } from './index'
import type { SessionUser, StudentDashboard, StudentRecord, TestInfo, Question } from '../types'

export interface Payment {
  id: string
  studentId: string
  student: string
  amount: number
  method: string
  paid: string
  reference: string
  teacher: string
}
export interface AuditEvent {
  id: string
  action: string
  detail: string
  time: string
  actor: string
}
export interface ManagedQuestion extends Question {
  answer: number
  explanation: string
  source: string
  reviewed: boolean
  archived?: boolean
  version: number
}
export interface AdminData {
  students: StudentRecord[]
  payments: Payment[]
  questions: ManagedQuestion[]
  tests: TestInfo[]
  audit: AuditEvent[]
  subjectPerformance: { subject: string; average: number }[]
}
interface AcademyState {
  user: SessionUser | null
  ready: boolean
  loading: boolean
  error: string
  refreshVersion: number
  demoEnabled: boolean
  qaPreview: boolean
  student: StudentDashboard | null
  admin: AdminData | null
  login: (username: string, password: string) => Promise<SessionUser>
  logout: () => Promise<void>
  refresh: () => Promise<void>
  updateUser: (user: SessionUser) => Promise<void>
}
const Context = createContext<AcademyState | null>(null)
export function AcademyProvider({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch()
  const [user, setUser] = useState<SessionUser | null>(null),
    [ready, setReady] = useState(false),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [demoEnabled, setDemoEnabled] = useState(false)
  const [qaPreview, setQaPreview] = useState(false)
  const [student, setStudent] = useState<StudentDashboard | null>(null),
    [admin, setAdmin] = useState<AdminData | null>(null)
  const userRef = useRef(user)
  userRef.current = user
  const sequence = useRef(0)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const refreshRequest = useRef<Promise<void> | null>(null)
  const loadData = useCallback(
    async (account: SessionUser) => {
      const version = ++sequence.current
      if (account.mustChangePassword) {
        setStudent(null)
        setAdmin(null)
        return
      }
      setLoading(true)
      setError('')
      try {
        const { data } = await api.get(
          account.role === 'admin' ? '/admin/bootstrap' : '/student/dashboard',
        )
        if (version !== sequence.current) return
        if (account.role === 'admin') {
          setAdmin(data)
          setStudent(null)
        } else {
          setStudent(data)
          setAdmin(null)
          dispatch(setResults(data.history))
        }
        setRefreshVersion((current) => current + 1)
      } catch (failure) {
        if (version === sequence.current) setError(errorMessage(failure))
        throw failure
      } finally {
        if (version === sequence.current) setLoading(false)
      }
    },
    [dispatch],
  )
  const updateUser = useCallback(
    async (account: SessionUser) => {
      setUser(account)
      userRef.current = account
      dispatch(setSession(account))
      await loadData(account)
    },
    [dispatch, loadData],
  )
  useEffect(() => {
    let active = true
    api
      .get('/health')
      .then((response) => {
        if (active) {
          setDemoEnabled(response.data.demoEnabled)
          setQaPreview(response.data.qaPreview === true)
        }
      })
      .catch(() => {})
    api
      .get('/auth/me')
      .then(async (response) => {
        if (active) await updateUser(response.data)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReady(true)
      })
    const reset = () => {
      sequence.current++
      setUser(null)
      dispatch(setSession(null))
      dispatch(discardDraft())
      setStudent(null)
      setAdmin(null)
      setLoading(false)
    }
    window.addEventListener('academy:unauthorized', reset)
    return () => {
      active = false
      window.removeEventListener('academy:unauthorized', reset)
    }
  }, [dispatch, updateUser])
  const login = async (username: string, password: string) => {
    const { data } = await api.post('/auth/login', { username, password })
    dispatch(discardDraft())
    await updateUser(data)
    return data as SessionUser
  }
  const logout = async () => {
    await api.post('/auth/logout')
    if (userRef.current) clearRecovery(userRef.current.id)
    sequence.current++
    setUser(null)
    userRef.current = null
    setStudent(null)
    setAdmin(null)
    dispatch(discardDraft())
    dispatch(setSession(null))
    dispatch(setResults([]))
  }
  const refresh = useCallback(async () => {
    if (!userRef.current) return
    if (!refreshRequest.current) {
      refreshRequest.current = loadData(userRef.current).finally(() => {
        refreshRequest.current = null
      })
    }
    await refreshRequest.current
  }, [loadData])
  return (
    <Context.Provider
      value={{
        user,
        ready,
        loading,
        error,
        refreshVersion,
        demoEnabled,
        qaPreview,
        student,
        admin,
        login,
        logout,
        refresh,
        updateUser,
      }}
    >
      {children}
    </Context.Provider>
  )
}
export function useAcademy() {
  const context = useContext(Context)
  if (!context) throw new Error('AcademyProvider is required')
  return context
}
