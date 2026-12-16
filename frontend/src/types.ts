export type Role = 'student' | 'admin'
export type SubjectCode = 'CA' | 'POL' | 'HIS' | 'GEO' | 'ECO' | 'GS1' | 'GS2' | 'MAT'
export interface Subject {
  code: SubjectCode
  name: string
  shortName: string
  description: string
  icon: string
  color: string
  progress: number
  questionCount?: number
  topics: string[]
}
export interface Question {
  id: string
  subject: SubjectCode
  topic: string
  question: string
  options: string[]
}
export interface TestInfo {
  id: string
  title: string
  type: 'practice' | 'mock'
  subject?: SubjectCode
  questionCount?: number
  durationSeconds?: number
  questionIds?: string[]
  status?: 'DEMO' | 'DRAFT' | 'PUBLISHED'
  demo?: boolean
  superseded?: boolean
}
export interface Draft {
  id: string
  testId: string
  startedAt: number
  deadline: number
  current: number
  answers: Record<string, number>
  marked: string[]
  visited: string[]
  questions: Question[]
  revision: number
  demo?: boolean
  title: string
}
export interface AttemptResult {
  id: string
  testId: string
  title: string
  completedAt: string
  score: number
  correct: number
  incorrect: number
  skipped: number
  total: number
  accuracy: number
  seconds: number
  answers?: Record<string, number>
  questionIds?: string[]
  breakdown?: {
    subject: SubjectCode
    correct: number
    incorrect: number
    skipped: number
    total: number
  }[]
  demo?: boolean
}
export interface StudentRecord {
  id: string
  name: string
  username: string
  initials: string
  joined: string
  expires: string
  status: 'Active' | 'Expired' | 'Suspended'
  attempts: number
  average: number
  color: string
}

export interface SessionUser {
  id: string
  name: string
  username: string
  role: Role
  mustChangePassword: boolean
  status: string
}
export interface ServerAttempt extends Draft {
  status: 'IN_PROGRESS' | 'COMPLETED'
  serverNow: number
  result?: AttemptResult
}
export interface AttemptSave {
  id: string
  status: ServerAttempt['status']
  revision: number
  serverNow: number
  deadline: number
  result?: AttemptResult
}
export interface Subscription {
  id?: string
  active: boolean
  status: 'Active' | 'Expired' | 'Suspended'
  expires: string
  starts: string
}
export interface StudentDashboard {
  subjects: (Subject & { questionCount: number })[]
  tests: TestInfo[]
  history: AttemptResult[]
  subscription: Subscription
  activeAttempt: ServerAttempt | null
  weeklyActivity: { day: string; questions: number }[]
  stats: { completed: number; average: number; practiced: number }
  demo: boolean
}
