import type { ExamSession, ItemStatus, ReviewFilter, ReviewItem } from './types'

export function itemStatus(selected: number, selectCount: number): ItemStatus {
  if (selected === 0) return 'unanswered'
  return selected < selectCount ? 'incomplete' : 'answered'
}

/** One row per question, in exam order, for the review screen and the question grid. */
export function reviewItems(s: ExamSession): ReviewItem[] {
  return s.questionIds.map((questionId, index) => {
    const selectCount = s.meta[questionId]?.selectCount ?? 1
    const selectedCount = s.answers[questionId]?.length ?? 0
    return {
      index,
      questionId,
      selectCount,
      selectedCount,
      status: itemStatus(selectedCount, selectCount),
      flagged: !!s.flagged[questionId],
    }
  })
}

/**
 * - all: every question
 * - unanswered: nothing selected, or fewer than "Select N" options (incomplete)
 * - flagged: flagged for review, answered or not
 */
export function filterReview(items: readonly ReviewItem[], filter: ReviewFilter): ReviewItem[] {
  switch (filter) {
    case 'all':
      return items.slice()
    case 'unanswered':
      return items.filter((i) => i.status !== 'answered')
    case 'flagged':
      return items.filter((i) => i.flagged)
  }
}

export interface ReviewCounts {
  all: number
  answered: number
  unanswered: number
  flagged: number
}

export function reviewCounts(items: readonly ReviewItem[]): ReviewCounts {
  const unanswered = items.filter((i) => i.status !== 'answered').length
  return {
    all: items.length,
    answered: items.length - unanswered,
    unanswered,
    flagged: items.filter((i) => i.flagged).length,
  }
}
