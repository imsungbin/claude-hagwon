import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { applyReviewPatch, type PatchableDraft } from '../../scripts/lib/review-patch.ts'
import type { Question } from '../data/types.ts'

const draft = (): PatchableDraft => ({
  stem: 'Which option?',
  options: [
    { id: 'A', text: 'First' },
    { id: 'B', text: 'Second' },
  ],
  explanation: 'B is right. PostToolUse can only inject context.',
  correctOptionIds: ['B'],
  optionRationales: { A: 'Wrong because of X.' },
})

describe('applyReviewPatch', () => {
  it('applies an exact-text edit, adds a rationale, sets refs and the key', () => {
    const d = draft()
    const problems: string[] = []
    applyReviewPatch(
      'x:1',
      {
        edits: [{ field: 'explanation', from: 'can only inject context', to: 'can add context or replace the output' }],
        rationales: { B: 'Right.' },
        refs: [{ url: 'https://code.claude.com/docs/en/hooks', title: 'Hooks' }],
        correctOptionIds: ['A'],
      },
      d,
      problems,
    )
    expect(problems).toEqual([])
    expect(d.explanation).toBe('B is right. PostToolUse can add context or replace the output.')
    expect(d.optionRationales).toEqual({ A: 'Wrong because of X.', B: 'Right.' })
    expect(d.refs).toHaveLength(1)
    expect(d.correctOptionIds).toEqual(['A'])
  })

  it('reports, never skips, a patch that no longer applies', () => {
    const cases: Parameters<typeof applyReviewPatch>[1][] = [
      { edits: [{ field: 'explanation', from: 'a sentence the source no longer has', to: 'y' }] },
      { edits: [{ field: 'explanation', from: 'e', to: 'E' }] }, // occurs more than once
      { edits: [{ field: 'optionRationales.B', from: 'x', to: 'y' }] }, // no such rationale
      { rationales: { A: 'again' } }, // the source already has one
      { rationales: { Z: 'unknown option' } },
      { options: { Z: 'unknown option' } },
      { correctOptionIds: ['Z'] },
      { refs: Array.from({ length: 4 }, (_, i) => ({ url: `https://example.com/${i}`, title: 't' })) },
      { refs: [{ url: 'http://example.com', title: 't' }] },
    ]
    for (const c of cases) {
      const problems: string[] = []
      applyReviewPatch('x:1', c, draft(), problems)
      expect(problems.length, JSON.stringify(c)).toBeGreaterThan(0)
    }
  })
})

describe('CCAR-F import with review.json', () => {
  const ROOT = resolve(import.meta.dirname, '../..')
  const MAIN = join(ROOT, 'scripts/import-ccar-f/main.ts')
  let tmp: string
  let readme: string
  let src: string
  let out: string
  let review: string

  const README = `# fixture

### Q1: Hook timing
> *Scenario: Developer Productivity with Claude*

**Question:**
A team needs a rule enforced before every commit. Which mechanism fits?

**Options:**
- A) A PostToolUse hook
- B) A PreToolUse hook
- C) A longer prompt
- D) A louder CLAUDE.md

**Correct Answer:** B — PreToolUse

**Why this is correct:**
PreToolUse runs before the tool. PostToolUse can only inject context.

**Why the others are weaker:**
- **A)** Runs after the commit exists.
- **C)** Prompts are probabilistic.

---
`

  const git = (...args: string[]) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-C', src, ...args], { encoding: 'utf8' })
    if (r.status !== 0) throw new Error(r.stderr)
  }
  const run = (...extra: string[]) =>
    spawnSync(process.execPath, [MAIN, '--src', tmp, '--out', out, '--review', review, '--only', 'avi', ...extra], { encoding: 'utf8' })
  const bank = () => JSON.parse(readFileSync(join(out, 'questions.avi.json'), 'utf8')) as Question[]

  beforeAll(() => {
    tmp = mkdtempSync(join(tmpdir(), 'ccar-import-'))
    src = join(tmp, 'claude-architect-exam-prep')
    out = join(tmp, 'out')
    review = join(tmp, 'review.json')
    mkdirSync(join(src, 'contrib'), { recursive: true })
    readme = join(src, 'README.md')
    writeFileSync(readme, README)
    writeFileSync(join(src, 'contrib/expanded-counter-explanations.json'), JSON.stringify({ questions: [{ question_id: 'Q1', domain: 'D1', correct_option: 'B' }] }))
    git('init', '-q')
    git('add', '-A')
    git('commit', '-q', '-m', 'fixture')
    writeFileSync(
      review,
      JSON.stringify({
        'avi:Q1': {
          edits: [{ field: 'explanation', from: 'PostToolUse can only inject context.', to: 'PostToolUse can add context or replace the output Claude sees.' }],
          rationales: { D: 'Still context, not enforcement.' },
          refs: [{ url: 'https://code.claude.com/docs/en/hooks', title: 'Hooks reference' }],
        },
      }),
    )
  })
  afterAll(() => rmSync(tmp, { recursive: true, force: true }))

  it('applies the patch and the edit survives a second import', () => {
    for (let i = 0; i < 2; i++) {
      const r = run()
      expect(r.status, r.stderr).toBe(0)
      const [q] = bank()
      expect(q!.explanation.en).toContain('PostToolUse can add context or replace the output Claude sees.')
      expect(q!.explanation.en).not.toContain('can only inject')
      expect(q!.optionRationales!.A!.en).toBe('Runs after the commit exists.')
      expect(q!.optionRationales!.D!.en).toBe('Still context, not enforcement.')
      expect(q!.refs).toEqual([{ url: 'https://code.claude.com/docs/en/hooks', title: 'Hooks reference' }])
    }
  })

  it('--compare finds no difference from the bank it just produced, and finds a hand edit to the bank', () => {
    expect(run('--compare').status).toBe(0)
    const qs = bank()
    qs[0]!.explanation.en += ' Hand edit.'
    writeFileSync(join(out, 'questions.avi.json'), JSON.stringify(qs, null, 2) + '\n')
    const r = run('--compare')
    expect(r.status).toBe(1)
    expect(r.stdout).toContain('ccar-f-avi-0001')
    expect(run().status).toBe(0) // a normal import restores it from sources + patches
  })

  it('fails loudly, and writes nothing, when the source sentence changed', () => {
    const before = readFileSync(join(out, 'questions.avi.json'), 'utf8')
    writeFileSync(readme, README.replace('PostToolUse can only inject context.', 'PostToolUse only injects context.'))
    git('commit', '-q', '-am', 'source edit')
    const r = run()
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('the source may have changed')
    expect(readFileSync(join(out, 'questions.avi.json'), 'utf8')).toBe(before)
  })

  it('fails loudly when a patch names an item the import no longer produces', () => {
    writeFileSync(readme, README)
    git('commit', '-q', '-am', 'restore')
    writeFileSync(review, JSON.stringify({ 'avi:Q99': { explanation: 'x' } }))
    const r = run()
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('avi:Q99 matches no surviving item')
  })
})
