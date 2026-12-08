import type { ContentLocale, ExamDefinition, Question } from '../data/types'
import { isEligible } from '../bank/validate'
import { mulberry32, shuffle, type Rng } from '../lib/random'
import { scenariosPerExam, scoredCountOf } from '../bank/exams'
import { optionsReferenceLetters } from '../bank/letters'
import type { ExamSession } from './types'

/**
 * Largest-remainder apportionment of `total` seats by `weights`.
 * Ties on the fractional part go to the earlier entry (stable, deterministic).
 * All-zero weights are treated as equal weights.
 */
export function largestRemainder(weights: readonly number[], total: number): number[] {
  if (weights.length === 0 || total <= 0) return weights.map(() => 0)
  const w = weights.map((x) => (Number.isFinite(x) && x > 0 ? x : 0))
  const sum = w.reduce((a, b) => a + b, 0)
  const eff = sum > 0 ? w : w.map(() => 1)
  const effSum = sum > 0 ? sum : eff.length
  const quotas = eff.map((x) => (x / effSum) * total)
  const seats = quotas.map(Math.floor)
  let left = total - seats.reduce((a, b) => a + b, 0)
  const order = quotas
    .map((q, i) => ({ i, frac: q - Math.floor(q), weight: eff[i]! }))
    .filter((x) => x.weight > 0)
    .sort((a, b) => b.frac - a.frac || a.i - b.i)
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) seats[order[k]!.i]! += 1
  return seats
}

/**
 * How many questions to draw per domain. Starts from the weight apportionment; when a
 * domain has fewer questions than its share, the shortfall is re-apportioned among the
 * domains that still have spare questions (again by weight), until filled or exhausted.
 */
export function allocateByDomain(
  domains: readonly { id: string; weight: number }[],
  total: number,
  available: Readonly<Record<string, number>>,
): Record<string, number> {
  const alloc: Record<string, number> = Object.fromEntries(domains.map((d) => [d.id, 0]))
  const cap = (id: string) => available[id] ?? 0
  const capacity = domains.reduce((a, d) => a + cap(d.id), 0)
  let remaining = Math.min(total, capacity)
  let active = domains.filter((d) => cap(d.id) > 0)
  while (remaining > 0 && active.length > 0) {
    const shares = largestRemainder(
      active.map((d) => d.weight),
      remaining,
    )
    active.forEach((d, i) => {
      const give = Math.min(shares[i]!, cap(d.id) - alloc[d.id]!)
      alloc[d.id]! += give
      remaining -= give
    })
    active = active.filter((d) => alloc[d.id]! < cap(d.id))
  }
  return alloc
}

export interface AssembleOptions {
  exam: ExamDefinition
  questions: readonly Question[]
  seed: number
  /** Defaults to exam.questionCount. */
  count?: number
  shuffleOptions?: boolean
  /** Scenarios drawn per exam. Defaults to `scenariosPerExam(exam)` (CCAR-F: 4 of 6). */
  scenarioCount?: number
}

/** Where the drawn questions came from, per tier (see assembleExam). */
export interface SourceTiers {
  drawnScenarios: number
  otherScenarios: number
  noScenario: number
}

export interface Assembly {
  questionIds: string[]
  optionOrder: Record<string, string[]> | null
  /** The scenarios drawn for this exam (empty when the exam defines none). */
  scenarioIds: string[]
  allocation: Record<string, number>
  tiers: SourceTiers
  /** How many questions short of `count` the bank was. */
  shortfall: number
  /** Drawn items that do not count toward the score, in exam order (see pickUnscored). */
  unscoredIds: string[]
}

const byIdAsc = (a: Question, b: Question) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/**
 * Seeded option order per question (option ids in display order). Questions whose options
 * refer to other options by letter ("Both B and C", "All of the above") keep source order.
 */
export function shuffleOptionOrder(questions: readonly Pick<Question, 'id' | 'options'>[], rng: Rng): Record<string, string[]> {
  const order: Record<string, string[]> = {}
  for (const q of questions) {
    const ids = q.options.map((o) => o.id)
    const shuffled = shuffle(ids, rng) // always consume the rng, so pinning one question never shifts the others
    order[q.id] = optionsReferenceLetters(q) ? ids : shuffled
  }
  return order
}

/** Options of a question in display order; `order` null/missing = source order. */
export function orderedOptions(q: Question, order: Record<string, string[]> | null | undefined): Question['options'] {
  const ids = order?.[q.id]
  if (!ids) return q.options
  const byId = new Map(q.options.map((o) => [o.id, o]))
  const out = ids.map((id) => byId.get(id)).filter((o): o is Question['options'][number] => !!o)
  // Defensive: if the stored order is stale (options changed), fall back to source order.
  return out.length === q.options.length ? out : q.options
}

/**
 * Draw an exam, reproducible from (bank, seed):
 * 1. Pick `scenarioCount` scenarios at random (the real exam draws 4 of 6).
 * 2. Split the question count across domains by weight (largest remainder; a domain with
 *    too few questions overall passes its shortfall to the others).
 * 3. Fill each domain's quota from the drawn scenarios first, then top up from the other
 *    scenarios, then from questions without a scenario.
 * 4. Shuffle the final order. `needs-fix` questions are never drawn.
 * 5. When the exam scores fewer items than it serves (`scoredCount`), mark that many as
 *    unscored (pickUnscored). The exam itself never shows which ones they are.
 */
export function assembleExam({ exam, questions, seed, count, shuffleOptions = false, scenarioCount }: AssembleOptions): Assembly {
  const target = count ?? exam.questionCount
  const rng = mulberry32(seed)

  const known = exam.scenarios.map((s) => s.id)
  const k = Math.max(0, Math.min(known.length, scenarioCount ?? scenariosPerExam(exam)))
  const drawn = new Set(shuffle(known, rng).slice(0, k))
  const tierOf = (q: Question) => (q.scenarioId && drawn.has(q.scenarioId) ? 0 : q.scenarioId && known.includes(q.scenarioId) ? 1 : 2)

  const byDomain = new Map<string, Question[]>()
  for (const d of exam.domains) byDomain.set(d.id, [])
  for (const q of questions) {
    if (!isEligible(q) || q.examCode !== exam.code) continue
    byDomain.get(q.domainId)?.push(q)
  }
  for (const list of byDomain.values()) list.sort(byIdAsc) // input order never affects the draw

  const available = Object.fromEntries([...byDomain].map(([id, list]) => [id, list.length]))
  const allocation = allocateByDomain(exam.domains, target, available)

  const tiers: SourceTiers = { drawnScenarios: 0, otherScenarios: 0, noScenario: 0 }
  const tierKey = ['drawnScenarios', 'otherScenarios', 'noScenario'] as const
  const picked: Question[] = []
  for (const d of exam.domains) {
    let need = allocation[d.id] ?? 0
    const pool = byDomain.get(d.id) ?? []
    for (const t of [0, 1, 2] as const) {
      if (need <= 0) break
      const take = shuffle(
        pool.filter((q) => tierOf(q) === t),
        rng,
      ).slice(0, need)
      picked.push(...take)
      tiers[tierKey[t]] += take.length
      need -= take.length
    }
  }
  const ordered = shuffle(picked, rng)

  return {
    questionIds: ordered.map((q) => q.id),
    optionOrder: shuffleOptions ? shuffleOptionOrder(ordered, rng) : null,
    scenarioIds: known.filter((id) => drawn.has(id)),
    allocation,
    tiers,
    shortfall: Math.max(0, target - ordered.length),
    unscoredIds: pickUnscored(exam, ordered, seed),
  }
}

/**
 * How many of `served` items are unscored: the exam's share (`questionCount - scoredCount` of
 * `questionCount`, CCAO-F 10 of 70), scaled down when the bank was short; at least one stays scored.
 */
export function unscoredCount(exam: Pick<ExamDefinition, 'questionCount' | 'scoredCount'>, served: number): number {
  const unscored = exam.questionCount - scoredCountOf(exam)
  if (unscored <= 0 || served <= 1) return 0
  return Math.min(served - 1, Math.floor((served * unscored) / exam.questionCount))
}

/** Salt for the unscored draw's own random stream (see pickUnscored). */
const UNSCORED_SALT = 0x2c1b3c6d

/**
 * Choose which drawn items are unscored, reproducibly from the seed. The scored items are
 * apportioned by domain weight first (largest remainder, capped by what each domain drew), so
 * the scored part follows the blueprint as closely as the whole draw does (CCAO-F: 70 drawn as
 * 11/14/10/13/10/12, scored 9/12/9/11/9/10); each domain's remainder is unscored, picked at
 * random within the domain. It draws from its own stream, so it never changes which questions
 * an exam gets or how their options are shuffled. Returns ids in the order given.
 */
export function pickUnscored(exam: ExamDefinition, drawn: readonly Pick<Question, 'id' | 'domainId'>[], seed: number): string[] {
  const n = unscoredCount(exam, drawn.length)
  if (n === 0) return []
  const byDomain = new Map<string, string[]>()
  for (const q of drawn) {
    const ids = byDomain.get(q.domainId)
    if (ids) ids.push(q.id)
    else byDomain.set(q.domainId, [q.id])
  }
  const available = Object.fromEntries([...byDomain].map(([id, ids]) => [id, ids.length]))
  const scored = allocateByDomain(exam.domains, drawn.length - n, available)
  const rng = mulberry32(seed ^ UNSCORED_SALT)
  const unscored = new Set<string>()
  for (const d of exam.domains) {
    const ids = [...(byDomain.get(d.id) ?? [])].sort()
    const k = ids.length - (scored[d.id] ?? 0)
    if (k > 0) for (const id of shuffle(ids, rng).slice(0, k)) unscored.add(id)
  }
  return drawn.filter((q) => unscored.has(q.id)).map((q) => q.id)
}

export interface CreateSessionOptions extends AssembleOptions {
  id: string
  now: number
  questionLocale: ContentLocale
}

export function createSession(opts: CreateSessionOptions): { session: ExamSession; assembly: Assembly } {
  const assembly = assembleExam(opts)
  const byId = new Map(opts.questions.map((q) => [q.id, q]))
  const meta: ExamSession['meta'] = {}
  for (const id of assembly.questionIds) {
    const q = byId.get(id)!
    meta[id] = { domainId: q.domainId, selectCount: q.selectCount }
  }
  const session: ExamSession = {
    id: opts.id,
    examCode: opts.exam.code,
    seed: opts.seed,
    questionIds: assembly.questionIds,
    meta,
    optionOrder: assembly.optionOrder,
    scenarioIds: assembly.scenarioIds,
    unscoredIds: assembly.unscoredIds,
    startedAt: opts.now,
    durationMs: opts.exam.durationMinutes * 60_000,
    questionLocale: opts.questionLocale,
    answers: {},
    flagged: {},
    struck: {},
    notes: '',
    currentIndex: 0,
  }
  return { session, assembly }
}
