/**
 * Tori, the study-mode mascot (a squirrel who buries acorns and digs them up later:
 * missed questions are buried acorns, reviewing is digging them up).
 *
 *   import { Tori, ToriSays, toriLine, TORI_SITUATION_MOOD } from '../mascot'
 *   <ToriSays mood={TORI_SITUATION_MOOD.wrong}>{toriLine('wrong', { seed: index })}</ToriSays>
 *
 * Study mode and results only. Tori never appears while a mock exam is running.
 */
export {
  Tori,
  TORI_DEFAULT_SIZE,
  TORI_DETAIL_FULL_SIZE,
  TORI_DETAIL_MIN_SIZE,
  TORI_GRAIN_FULL_SIZE,
  TORI_GRAIN_MIN_SIZE,
  TORI_GRAIN_SOFT_SIZE,
  type ToriProps,
} from './Tori'
export { toriLabel } from './labels'
export { ToriSays, type ToriSaysPlacement, type ToriSaysProps } from './ToriSays'
export { TORI_MOODS, isToriMood, type ToriMood } from './moods'
export {
  TORI_SITUATIONS,
  TORI_SITUATION_MOOD,
  toriLine,
  toriLineCount,
  toriLines,
  type ToriCountSituation,
  type ToriLineOptions,
  type ToriSituation,
} from './lines'
