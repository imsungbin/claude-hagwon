import { addDays, daysBetween, type DayKey } from '../lib/day'

/**
 * Leitner spaced repetition for missed questions ("acorns").
 *
 * - A question enters box 1 when answered wrong (practice or mock exam), due tomorrow.
 * - A correct answer on a *due* card moves it up one box; the next review is
 *   `INTERVAL_DAYS[box - 1]` days later. Correct on box 5 = mastered (leaves the queue).
 * - A wrong answer on any card sends it back to box 1, due tomorrow.
 * - A correct answer on a card that is not due yet changes nothing (no cramming credit).
 * Due dates are local calendar days, so "due today" is stable for the whole day.
 */

export const BOX_COUNT = 5
/** Days until the next review after landing in box 1..5. */
export const INTERVAL_DAYS = [1, 2, 4, 8, 16] as const

export interface Card {
  questionId: string
  examCode: string
  domainId: string
  box: number
  due: DayKey
  /** How many times this question was missed. */
  lapses: number
  lastReviewed: DayKey
  mastered: boolean
}

export interface CardRef {
  questionId: string
  examCode: string
  domainId: string
}

export function isDue(card: Card, today: DayKey): boolean {
  return !card.mastered && daysBetween(card.due, today) >= 0
}

export interface ReviewOutcome {
  card: Card | undefined
  /** The answer was a scheduled review of a due card. */
  wasDue: boolean
  /** Correct answer on a due card that had been missed before (earns XP). */
  recovered: boolean
}

export function scheduleAnswer(card: Card | undefined, ref: CardRef, correct: boolean, today: DayKey): ReviewOutcome {
  if (!card) {
    if (correct) return { card: undefined, wasDue: false, recovered: false }
    return {
      card: { ...ref, box: 1, due: addDays(today, INTERVAL_DAYS[0]), lapses: 1, lastReviewed: today, mastered: false },
      wasDue: false,
      recovered: false,
    }
  }
  const wasDue = isDue(card, today)
  if (!correct) {
    return {
      card: { ...card, box: 1, due: addDays(today, INTERVAL_DAYS[0]), lapses: card.lapses + 1, lastReviewed: today, mastered: false },
      wasDue,
      recovered: false,
    }
  }
  if (!wasDue) return { card: { ...card, lastReviewed: today }, wasDue, recovered: false }
  if (card.box >= BOX_COUNT) {
    return { card: { ...card, lastReviewed: today, mastered: true }, wasDue, recovered: card.lapses > 0 }
  }
  const box = card.box + 1
  return {
    card: { ...card, box, due: addDays(today, INTERVAL_DAYS[box - 1]!), lastReviewed: today },
    wasDue,
    recovered: card.lapses > 0,
  }
}

/** Due cards (optionally for one exam), oldest due first, then lowest box. */
export function dueCards(cards: Iterable<Card>, today: DayKey, examCode?: string): Card[] {
  return [...cards]
    .filter((c) => isDue(c, today) && (!examCode || c.examCode === examCode))
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.box - b.box || (a.questionId < b.questionId ? -1 : 1)))
}
