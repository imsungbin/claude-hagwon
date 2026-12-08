import { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Question } from '../data/types'
import type { Bank } from '../bank/load'
import { abandonActiveExam, submitActiveExam, updateActiveExam, useActiveExam } from './store'
import * as S from './session'
import { orderedOptions } from './assemble'
import { reviewCounts, reviewItems } from './review'
import { crossedThreshold, isExpired, remainingMs } from './timer'
import type { Attempt, ExamSession } from './types'

/** Current time, ticking while enabled. `null` until mounted (keeps prerender/hydration stable). */
export function useNow(intervalMs = 500, enabled = true): number | null {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    if (!enabled) return
    const tick = () => setNow(Date.now())
    tick()
    const id = setInterval(tick, intervalMs)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [intervalMs, enabled])
  return now
}

/**
 * The exam clock's tick: one shared 500 ms interval (plus a tick when the tab becomes visible)
 * that runs only while something listens. Screens read it through `useRemaining`, which
 * re-renders a component only when the value it selects changes, so the session page
 * re-renders the clock once a second and not the whole question sheet twice a second.
 */
const TICK_MS = 500
/** Time of the latest tick; `null` while idle until something reads it. */
let tickNow: number | null = null
const tickListeners = new Set<() => void>()
let stopTicking: (() => void) | null = null

function tick() {
  tickNow = Date.now()
  tickListeners.forEach((l) => l())
}

/** Subscribe to the shared exam tick. Exported for tests. */
export function subscribeTick(listener: () => void): () => void {
  tickListeners.add(listener)
  if (!stopTicking) {
    tickNow = Date.now()
    const id = setInterval(tick, TICK_MS)
    document.addEventListener('visibilitychange', tick)
    stopTicking = () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }
  return () => {
    tickListeners.delete(listener)
    if (tickListeners.size === 0 && stopTicking) {
      stopTicking()
      stopTicking = null
      tickNow = null
    }
  }
}

/**
 * Time of the latest tick. While idle, the first read takes the current time and keeps it
 * until ticking starts, so repeated reads during one render agree (useSyncExternalStore
 * requires a stable snapshot).
 */
export function tickTime(): number {
  if (tickNow === null) tickNow = Date.now()
  return tickNow
}

/**
 * A value derived from the session's remaining time, e.g. the formatted clock or the urgency
 * band. The calling component re-renders only when `select` returns a different value
 * (compared with Object.is), so `select` should return a primitive.
 */
export function useRemaining<T>(session: Pick<ExamSession, 'startedAt' | 'durationMs'>, select: (remainingMs: number) => T): T {
  return useSyncExternalStore(
    subscribeTick,
    () => select(remainingMs(session, tickTime())),
    () => select(remainingMs(session, session.startedAt)),
  )
}

export interface Countdown {
  /** True once the countdown reached 0 (the exam then submits itself). */
  expired: boolean
  /** Set when a threshold (15/5/1 min left) was just crossed; for an aria-live region. */
  announceMinutes: number | undefined
}

/**
 * Countdown events for a session: calls `onExpire` once when it reaches 0 (also right after
 * a reload) and reports threshold crossings. It follows the tick without re-rendering the
 * caller; read the remaining time itself with `useRemaining`.
 */
export function useExamCountdown(session: ExamSession | null, onExpire: () => void): Countdown {
  const prev = useRef<number | null>(null)
  const [announceMinutes, setAnnounce] = useState<number | undefined>()
  const [expiredId, setExpiredId] = useState<string | null>(null)
  const expiredFor = useRef<string | null>(null)
  const expire = useEffectEvent(onExpire)

  // Only the clock fields matter here; the session object itself changes on every answer.
  const id = session?.id
  const startedAt = session?.startedAt
  const durationMs = session?.durationMs
  useEffect(() => {
    if (id === undefined || startedAt === undefined || durationMs === undefined) return
    const timing = { startedAt, durationMs }
    const check = () => {
      const now = tickTime()
      const remaining = remainingMs(timing, now)
      if (prev.current !== null) {
        const m = crossedThreshold(prev.current, remaining)
        if (m !== undefined) setAnnounce(m)
      }
      prev.current = remaining
      if (isExpired(timing, now) && expiredFor.current !== id) {
        expiredFor.current = id
        setExpiredId(id)
        expire()
      }
    }
    const unsubscribe = subscribeTick(check)
    check()
    return unsubscribe
  }, [id, startedAt, durationMs])

  return { expired: !!session && expiredId === session.id, announceMinutes }
}

export interface ExamKeyHandlers {
  next(): void
  prev(): void
  flag(): void
  /** 0-based option position in display order. */
  selectPosition(index: number): void
  toggleHelp(): void
}

const isTextEntry = (el: EventTarget | null) => {
  if (!(el instanceof HTMLElement)) return false
  if (el.isContentEditable) return true
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true
  if (el instanceof HTMLInputElement) return !['radio', 'checkbox', 'button', 'submit', 'reset'].includes(el.type)
  return false
}

/**
 * Exam shortcuts: N next, P previous, F flag, 1–9 or A–E select option, ? help.
 * Ignored while typing (notes textarea) and when a modifier key is held.
 */
export function useExamKeyboard(handlers: ExamKeyHandlers, enabled: boolean): void {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTextEntry(e.target)) return
    const k = e.key
    if (k === '?') handlers.toggleHelp()
    else if (k === 'n' || k === 'N') handlers.next()
    else if (k === 'p' || k === 'P') handlers.prev()
    else if (k === 'f' || k === 'F') handlers.flag()
    else if (/^[1-9]$/.test(k)) handlers.selectPosition(Number(k) - 1)
    else if (/^[a-eA-E]$/.test(k)) handlers.selectPosition(k.toUpperCase().charCodeAt(0) - 65)
    else return
    e.preventDefault()
  })
  useEffect(() => {
    if (!enabled) return
    const listener = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [enabled])
}

export type ExamSessionView =
  | { status: 'none' }
  | { status: 'loading' }
  /** Session references questions no longer in the bank. Offer abandon. */
  | { status: 'broken'; session: ExamSession; missing: string[] }
  | { status: 'active'; controller: ExamController }

export interface ExamController {
  session: ExamSession
  bank: Bank
  index: number
  total: number
  question: Question
  options: Question['options']
  selected: string[]
  struck: string[]
  flagged: boolean
  countdown: Countdown
  items: ReturnType<typeof reviewItems>
  counts: ReturnType<typeof reviewCounts>
  select(optionId: string): void
  toggleStrike(optionId: string): void
  toggleFlag(): void
  next(): void
  prev(): void
  goTo(index: number): void
  setNotes(notes: string): void
  submit(): Attempt | undefined
  abandon(): void
}

/**
 * Everything the in-session screen needs. `onSubmitted` is called with the attempt after
 * a manual submit or the automatic submit at 0:00.
 */
export function useExamSession(bank: Bank | undefined, onSubmitted: (a: Attempt) => void): ExamSessionView {
  const session = useActiveExam()

  // useExamCountdown calls the latest version of this (it is an effect event there).
  const autoSubmit = () => {
    if (!bank) return
    const a = submitActiveExam(bank, { autoSubmitted: true })
    if (a) onSubmitted(a)
  }

  const usable = !!session && !!bank && session.examCode === bank.exam.code
  const countdown = useExamCountdown(usable ? session : null, autoSubmit)

  const missing = useMemo(
    () => (usable ? session.questionIds.filter((id) => !bank.byId.has(id)) : []),
    [usable, session, bank],
  )
  const items = useMemo(() => (session ? reviewItems(session) : []), [session])
  const counts = useMemo(() => reviewCounts(items), [items])

  if (!session) return { status: 'none' }
  if (!bank) return { status: 'loading' }
  if (session.examCode !== bank.exam.code || missing.length > 0) return { status: 'broken', session, missing }

  const qid = S.currentQuestionId(session)!
  const question = bank.byId.get(qid)!
  return {
    status: 'active',
    controller: {
      session,
      bank,
      index: session.currentIndex,
      total: session.questionIds.length,
      question,
      options: orderedOptions(question, session.optionOrder),
      selected: session.answers[qid] ?? [],
      struck: session.struck[qid] ?? [],
      flagged: !!session.flagged[qid],
      countdown,
      items,
      counts,
      select: (o) => updateActiveExam((s) => S.selectOption(s, qid, o)),
      toggleStrike: (o) => updateActiveExam((s) => S.toggleStrike(s, qid, o)),
      toggleFlag: () => updateActiveExam((s) => S.toggleFlag(s, qid)),
      next: () => updateActiveExam(S.next),
      prev: () => updateActiveExam(S.prev),
      goTo: (i) => updateActiveExam((s) => S.goTo(s, i)),
      setNotes: (n) => updateActiveExam((s) => S.setNotes(s, n)),
      submit: () => {
        const a = submitActiveExam(bank)
        if (a) onSubmitted(a)
        return a
      },
      abandon: abandonActiveExam,
    },
  }
}
