/**
 * Where a note was opened from, carried in the history entry's state (never in the URL, so a
 * note's address stays the same for everyone). The note page offers the way back to it; a
 * note opened any other way (a bookmark, the index) leads back to the index.
 */
export type NoteFrom =
  /** Study practice: the question is still in the stored practice, with its feedback. */
  | { kind: 'practice' }
  /** A mock exam's result review, at one question. */
  | { kind: 'result'; attemptId: string; number: number }

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Set by the link under an explanation (components/study/NoteLink.tsx). */
    noteFrom?: NoteFrom
    /** Set by a note's way back to practice: show the explanation again, as it was left. */
    reopenExplanation?: boolean
  }
}
