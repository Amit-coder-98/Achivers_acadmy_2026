import { subjects as catalog } from '../data/catalog'
import type { AdminData } from '../store/AcademyContext'
import type {
  AttemptResult,
  ServerAttempt,
  SessionUser,
  StudentDashboard,
  TestInfo,
} from '../types'

export function createRouteFixtures() {
  const studentUser: SessionUser = {
    id: 'route-student',
    name: 'Route Student',
    username: 'route.student',
    role: 'student',
    status: 'Active',
    mustChangePassword: false,
  }
  const teacherUser: SessionUser = {
    ...studentUser,
    id: 'route-teacher',
    name: 'Route Teacher',
    username: 'route.teacher',
    role: 'admin',
  }
  const questions = catalog.flatMap((subject) =>
    Array.from({ length: 4 }, (_, index) => ({
      id: `${subject.code}-${index}`,
      subject: subject.code,
      topic: subject.topics[0],
      question: `Which answer is labelled A in ${subject.shortName}, sample ${index + 1}?`,
      options: ['Option A', 'Option B', 'Option C', 'Option D'],
      answer: 0,
      explanation: 'The first option is labelled A.',
      source: 'Isolated test fixture',
      reviewed: false,
      version: 1,
    })),
  )
  const tests: TestInfo[] = catalog.map((subject) => ({
    id: subject.code.toLowerCase(),
    title: subject.shortName,
    subject: subject.code,
    type: 'practice',
    questionCount: 4,
    durationSeconds: 3600,
    status: 'DEMO',
    demo: true,
    questionIds: questions.filter((q) => q.subject === subject.code).map((q) => q.id),
  }))
  tests.push(
    ...['mock-01', 'mock-02'].map(
      (id): TestInfo => ({
        id,
        title: `Mock test ${id.slice(-2)}`,
        type: 'mock',
        questionCount: 16,
        durationSeconds: 3600,
        status: 'DEMO',
        demo: true,
        questionIds: questions
          .filter((_, index) => index % 2 === (id === 'mock-01' ? 0 : 1))
          .map((q) => q.id),
      }),
    ),
  )
  const ids = questions.filter((q) => q.subject === 'POL').map((q) => q.id)
  const history: AttemptResult[] = Array.from({ length: 10 }, (_, index) => ({
    id: `result-${index}`,
    testId: 'pol',
    title: 'Indian Polity',
    completedAt: `2026-12-${String(5 - (index % 5)).padStart(2, '0')}T09:00:00+00:00`,
    correct: 2,
    incorrect: 1,
    skipped: 1,
    total: 4,
    score: 1.75,
    accuracy: 66.67,
    seconds: 150,
    questionIds: ids,
    answers: { [ids[0]]: 0, [ids[1]]: 0, [ids[2]]: 1 },
    breakdown: [{ subject: 'POL', correct: 2, incorrect: 1, skipped: 1, total: 4 }],
    demo: true,
  }))
  const student: StudentDashboard = {
    subjects: catalog.map((subject) => ({
      ...subject,
      questionCount: 4,
      progress: subject.code === 'POL' ? 75 : 0,
    })),
    tests,
    history,
    subscription: {
      id: 'test-subscription',
      active: true,
      status: 'Active',
      starts: '2026-11-01',
      expires: '2027-12-31',
    },
    activeAttempt: null,
    weeklyActivity: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, index) => ({
      day,
      questions: index * 4,
    })),
    stats: { completed: history.length, average: 43.75, practiced: 30 },
    demo: true,
  }
  const admin: AdminData = {
    students: [
      {
        id: studentUser.id,
        name: studentUser.name,
        username: studentUser.username,
        initials: 'RS',
        joined: '2026-11-01',
        expires: '2027-12-31',
        status: 'Active',
        attempts: history.length,
        average: 43.75,
        color: 'blue',
      },
    ],
    payments: [
      {
        id: 'payment-1',
        studentId: studentUser.id,
        student: studentUser.name,
        amount: 1500,
        method: 'UPI',
        paid: '2026-11-01',
        reference: 'UI fixture',
        teacher: teacherUser.name,
      },
    ],
    questions,
    tests,
    audit: [
      {
        id: 'event-1',
        actor: teacherUser.name,
        action: 'Student enrolled',
        detail: 'An isolated test record was created.',
        time: '2026-12-05T09:00:00+00:00',
      },
    ],
    subjectPerformance: catalog.map((subject) => ({
      subject: subject.code,
      average: subject.code === 'POL' ? 43.75 : 0,
    })),
  }
  const result = history[0]
  const review = questions
    .filter((question) => ids.includes(question.id))
    .map((question) => ({ ...question, selected: result.answers?.[question.id] ?? null }))
  return { studentUser, teacherUser, student, admin, result, review }
}

export function fixtureAttempt(fixtures: ReturnType<typeof createRouteFixtures>): ServerAttempt {
  const test = fixtures.student.tests.find((item) => item.subject === 'POL')!
  const ids = test.questionIds || []
  const now = Date.now()
  return {
    id: 'route-attempt',
    testId: test.id,
    title: test.title,
    status: 'IN_PROGRESS',
    revision: 0,
    startedAt: now,
    deadline: now + 3600000,
    serverNow: now / 1000,
    answers: {},
    marked: [],
    current: 0,
    visited: ids.slice(0, 1),
    demo: true,
    questions: ids
      .map((id) => fixtures.admin.questions.find((question) => question.id === id)!)
      .map(({ id, subject, topic, question, options }) => ({
        id,
        subject,
        topic,
        question,
        options,
      })),
  }
}
