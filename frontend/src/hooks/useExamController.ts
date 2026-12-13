import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import { api, errorMessage } from '../services/api'
import { useAcademy } from '../store/AcademyContext'
import {
  acknowledgeSave,
  clearRecovery,
  discardDraft,
  hydrateAttempt,
  restoreBuffer,
  setConflict,
  store,
  useAppDispatch,
  useAppSelector,
} from '../store'
import type { AttemptSave, ServerAttempt } from '../types'

export function useExamController() {
  const { testId = '' } = useParams(),
    navigate = useNavigate(),
    dispatch = useAppDispatch()
  const { user, refresh } = useAcademy()
  const draft = useAppSelector((state) => state.exam.draft),
    storageAvailable = useAppSelector((state) => state.exam.storageAvailable),
    conflict = useAppSelector((state) => state.exam.conflict)
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [syncStatus, setSyncStatus] = useState('Saved to server')
  const [now, setNow] = useState(Date.now()),
    [submitting, setSubmitting] = useState(false)
  const clockAnchor = useRef({ serverMs: Date.now(), monotonicMs: performance.now() })
  const [submitOpen, setSubmitOpen] = useState(false),
    [exitOpen, setExitOpen] = useState(false),
    [paletteOpen, setPaletteOpen] = useState(false)
  const inflight = useRef<Promise<boolean> | null>(null),
    automatic = useRef(false)
  const load = useCallback(
    async (recover = true) => {
      setLoading(true)
      setError('')
      let buffer: {
        id: string
        revision: number
        answers: Record<string, number>
        marked: string[]
        visited: string[]
        current: number
      } | null = null
      try {
        if (recover && user)
          buffer = JSON.parse(localStorage.getItem(`achivers-draft-${user.id}`) || 'null')
      } catch {
        /* Ignore invalid recovery data. */
      }
      try {
        const current = store.getState().exam.draft
        let attempt: ServerAttempt | null = (
          await api.get(current?.testId === testId ? `/attempts/${current.id}` : '/attempts/active')
        ).data
        if (!attempt && buffer?.id) attempt = (await api.get(`/attempts/${buffer.id}`)).data
        if (attempt?.status === 'COMPLETED') {
          if (user) clearRecovery(user.id)
          dispatch(discardDraft())
          await refresh()
          navigate(`/results/${attempt.id}`, { replace: true })
          return
        }
        if (attempt) {
          clockAnchor.current = {
            serverMs: attempt.serverNow * 1000,
            monotonicMs: performance.now(),
          }
          setNow(attempt.serverNow * 1000)
          dispatch(hydrateAttempt(attempt))
          if (buffer?.id === attempt.id) {
            if (
              buffer.revision === attempt.revision &&
              buffer.answers &&
              Array.isArray(buffer.marked) &&
              Array.isArray(buffer.visited)
            ) {
              const allowed = new Set(attempt.questions.map((question) => question.id))
              const answers = Object.fromEntries(
                Object.entries(buffer.answers).filter(
                  ([id, answer]) =>
                    allowed.has(id) && Number.isInteger(answer) && answer >= 0 && answer <= 3,
                ),
              )
              dispatch(
                restoreBuffer({
                  answers,
                  marked: buffer.marked.filter((id) => allowed.has(id)),
                  visited: buffer.visited.filter((id) => allowed.has(id)),
                  current: Math.max(
                    0,
                    Math.min(Number(buffer.current) || 0, attempt.questions.length - 1),
                  ),
                }),
              )
              setSyncStatus('Recovered answers · pending save')
            } else {
              if (buffer.answers && Array.isArray(buffer.marked) && Array.isArray(buffer.visited))
                dispatch(
                  restoreBuffer({
                    answers: buffer.answers,
                    marked: buffer.marked,
                    visited: buffer.visited,
                    current: Math.max(
                      0,
                      Math.min(Number(buffer.current) || 0, attempt.questions.length - 1),
                    ),
                    revision: buffer.revision,
                  }),
                )
              dispatch(setConflict())
              setSyncStatus('Another tab has newer answers')
              setError(
                'Your recovery copy differs from the server. Load the saved version to replace local changes and continue.',
              )
            }
          }
        }
      } catch (failure) {
        setError(errorMessage(failure))
      } finally {
        setLoading(false)
      }
    },
    [dispatch, navigate, refresh, testId, user],
  )
  useEffect(() => {
    void load()
  }, [load])
  const save = useCallback(
    async function persist(submit = false): Promise<boolean> {
      while (inflight.current) {
        const accepted = await inflight.current
        if (!accepted) return false
      }
      const job = (async () => {
        const state = store.getState().exam,
          current = state.draft
        if (!current || (state.conflict && !submit)) return false
        if (state.conflict) {
          setError('Load the saved version to resolve the other-tab conflict before submitting.')
          return false
        }
        if (!submit && state.editVersion === state.savedVersion) return true
        if (submit) setSubmitting(true)
        setSyncStatus('Saving…')
        setError('')
        try {
          const payload = {
            revision: current.revision,
            answers: Object.fromEntries(
              current.questions.map((question) => [
                question.id,
                current.answers[question.id] ?? null,
              ]),
            ),
            marked: current.marked,
            current: current.current,
            visited: current.visited,
          }
          const response = submit
            ? await api.post(`/attempts/${current.id}/submit`, payload)
            : await api.patch(`/attempts/${current.id}/answers`, payload)
          const accepted: AttemptSave = response.data
          clockAnchor.current = {
            serverMs: accepted.serverNow * 1000,
            monotonicMs: performance.now(),
          }
          setNow(accepted.serverNow * 1000)
          if (accepted.status === 'COMPLETED') {
            if (user) clearRecovery(user.id)
            dispatch(discardDraft())
            void refresh().catch(() => {})
            navigate(`/results/${accepted.id}`, { replace: true })
          } else {
            dispatch(acknowledgeSave({ attempt: accepted, version: state.editVersion }))
            const latest = store.getState().exam
            setSyncStatus(
              latest.editVersion === latest.savedVersion ? 'Saved to server' : 'New changes · pending save',
            )
          }
          // Expired saves navigate to results; the exit action must not replace that route.
          return accepted.status !== 'COMPLETED' || submit
        } catch (failure) {
          if (axios.isAxiosError(failure) && failure.response?.status === 409) {
            dispatch(setConflict())
            setSyncStatus('Another tab has newer answers')
          } else setSyncStatus('Offline or unavailable · pending save')
          setError(errorMessage(failure))
          if (submit) setSubmitOpen(true)
          return false
        } finally {
          setSubmitting(false)
        }
      })()
      inflight.current = job
      let saved: boolean
      try {
        saved = await job
      } finally {
        if (inflight.current === job) inflight.current = null
      }
      const latest = store.getState().exam
      if (saved && !submit && latest.draft && latest.editVersion !== latest.savedVersion)
        return persist(false)
      return saved
    },
    [dispatch, navigate, refresh, user],
  )
  useEffect(() => {
    const serverClock = () =>
      clockAnchor.current.serverMs + performance.now() - clockAnchor.current.monotonicMs
    const timer = setInterval(() => setNow(serverClock()), 1000)
    const focus = () => {
      setNow(serverClock())
      void save()
    }
    const unload = (event: BeforeUnloadEvent) => {
      const state = store.getState().exam
      if (state.draft && state.editVersion !== state.savedVersion) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    const autoSave = setInterval(() => void save(), 15000)
    const online = () => {
      automatic.current = false
      void save()
    }
    window.addEventListener('focus', focus)
    window.addEventListener('online', online)
    window.addEventListener('beforeunload', unload)
    return () => {
      clearInterval(timer)
      clearInterval(autoSave)
      window.removeEventListener('focus', focus)
      window.removeEventListener('online', online)
      window.removeEventListener('beforeunload', unload)
    }
  }, [save])
  const remaining = draft ? Math.max(0, Math.ceil((draft.deadline - now) / 1000)) : 0
  useEffect(() => {
    if (!loading && draft && remaining === 0 && !automatic.current) {
      automatic.current = true
      if (conflict) void load(false)
      else void save(true)
    }
  }, [draft, remaining, loading, save, conflict, load])
  return {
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
    submit: () => save(true),
    reloadSaved: () => load(false),
  }
}
