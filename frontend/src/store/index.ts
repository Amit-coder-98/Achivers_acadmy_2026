import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { useDispatch, useSelector } from 'react-redux'
import type { Draft, AttemptResult, AttemptSave, SessionUser, ServerAttempt } from '../types'

const sessionSlice = createSlice({
  name: 'session',
  initialState: { user: null as SessionUser | null, role: 'student', name: '' },
  reducers: {
    setSession(state, action: PayloadAction<SessionUser | null>) {
      state.user = action.payload
      state.name = action.payload?.name || ''
      state.role = action.payload?.role || 'student'
    },
  },
})
const examSlice = createSlice({
  name: 'exam',
  initialState: {
    draft: null as Draft | null,
    results: [] as AttemptResult[],
    storageAvailable: true,
    editVersion: 0,
    savedVersion: 0,
    conflict: false,
  },
  reducers: {
    hydrateAttempt(state, action: PayloadAction<ServerAttempt>) {
      state.draft = action.payload
      state.editVersion = 0
      state.savedVersion = 0
      state.conflict = false
    },
    setResults(state, action: PayloadAction<AttemptResult[]>) {
      state.results = action.payload
    },
    answerQuestion(state, action: PayloadAction<{ id: string; answer: number | null }>) {
      if (!state.draft || state.conflict) return
      if (action.payload.answer === null) delete state.draft.answers[action.payload.id]
      else state.draft.answers[action.payload.id] = action.payload.answer
      state.editVersion++
    },
    jumpQuestion(state, action: PayloadAction<number>) {
      if (!state.draft) return
      state.draft.current = Math.max(0, Math.min(action.payload, state.draft.questions.length - 1))
      const id = state.draft.questions[state.draft.current].id
      if (!state.draft.visited.includes(id)) state.draft.visited.push(id)
      state.editVersion++
    },
    toggleMarked(state, action: PayloadAction<string>) {
      if (!state.draft || state.conflict) return
      state.draft.marked = state.draft.marked.includes(action.payload)
        ? state.draft.marked.filter((id) => id !== action.payload)
        : [...state.draft.marked, action.payload]
      state.editVersion++
    },
    acknowledgeSave(state, action: PayloadAction<{ attempt: AttemptSave; version: number }>) {
      if (!state.draft || state.draft.id !== action.payload.attempt.id) return
      state.draft.revision = action.payload.attempt.revision
      state.savedVersion = action.payload.version
    },
    restoreBuffer(state, action: PayloadAction<Partial<Draft>>) {
      if (!state.draft) return
      Object.assign(state.draft, action.payload)
      state.editVersion++
    },
    setConflict(state) {
      state.conflict = true
    },
    discardDraft(state) {
      state.draft = null
      state.conflict = false
      state.editVersion = 0
      state.savedVersion = 0
    },
    storageFailed(state) {
      state.storageAvailable = false
    },
  },
})
export const { setSession } = sessionSlice.actions
export const {
  hydrateAttempt,
  setResults,
  answerQuestion,
  jumpQuestion,
  toggleMarked,
  acknowledgeSave,
  restoreBuffer,
  setConflict,
  discardDraft,
  storageFailed,
} = examSlice.actions
export const store = configureStore({
  reducer: { session: sessionSlice.reducer, exam: examSlice.reducer },
})
let previousDraft: Draft | null = null
store.subscribe(() => {
  const { exam, session } = store.getState()
  if (!session.user || exam.draft === previousDraft) return
  previousDraft = exam.draft
  try {
    const key = `achivers-draft-${session.user.id}`
    if (!exam.draft || exam.editVersion === exam.savedVersion) localStorage.removeItem(key)
    else {
      const { id, answers, current, visited, marked, revision } = exam.draft
      localStorage.setItem(key, JSON.stringify({ id, answers, current, visited, marked, revision }))
    }
  } catch {
    if (exam.storageAvailable) store.dispatch(storageFailed())
  }
})
export function clearRecovery(userId: string) {
  try {
    localStorage.removeItem(`achivers-draft-${userId}`)
  } catch {
    /* Storage may be unavailable. */
  }
}
export type RootState = ReturnType<typeof store.getState>
export const useAppDispatch = useDispatch.withTypes<typeof store.dispatch>()
export const useAppSelector = useSelector.withTypes<RootState>()
