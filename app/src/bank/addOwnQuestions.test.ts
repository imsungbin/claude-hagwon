import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadQuestionFiles, OWN_SLUG } from '../../scripts/i18n/overlay.ts'
import { checkOwnFile, mergeOwn, OWN_SOURCE, type OwnCtx } from '../../scripts/lib/ownQuestions.ts'
import { EXAMS } from './exams'

const exam = EXAMS.find((e) => e.code === 'CCAR-F')!
const ledger = (task: string) =>
  task === '1.1' || task === '4.3'
    ? {
        facts: new Map([
          ['f1', 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works.md'],
          ['f2', 'https://support.claude.com/en/articles/1-untitled'],
        ]),
        titles: new Map([['https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works', 'How tool use works']]),
      }
    : undefined
const ctx = (bankStems = new Map<string, string>()): OwnCtx => ({ exam: 'ccar-f', examDef: exam, ledger, extraTitles: new Map(), bankStems })

const good = (over: Record<string, unknown> = {}) => ({
  taskId: '1.1',
  scenarioId: 'customer-support-resolution-agent',
  type: 'single',
  selectCount: 1,
  stem: { en: 'What should the loop base its next step on?', ko: '루프는 다음 동작을 무엇으로 정해야 하나요?' },
  options: [
    { id: 'A', text: { en: 'Whether the response has text', ko: '응답에 텍스트가 있는지' } },
    { id: 'B', text: { en: 'The `stop_reason` of the response', ko: '응답의 `stop_reason` 값' } },
    { id: 'C', text: { en: 'A fixed number of iterations', ko: '미리 정한 반복 횟수' } },
  ],
  correctOptionIds: ['B'],
  explanation: { en: 'The loop follows `stop_reason`.', ko: '루프는 `stop_reason`을 보고 정해요.' },
  optionRationales: {
    A: { en: 'Text can come with a tool call.', ko: '텍스트가 도구 호출과 함께 올 수 있어요.' },
    C: { en: 'A count ignores the response.', ko: '횟수는 응답을 보지 않아요.' },
  },
  refs: ['f1'],
  ...over,
})
const bad = (over: Record<string, unknown>, c = ctx()) => checkOwnFile(c, '1.1', [good(over)]).errors.join('\n')

describe('checkOwnFile', () => {
  it('accepts a good question and fills in what the writer does not give', () => {
    const r = checkOwnFile(ctx(), '1.1', [good()])
    expect(r.errors).toEqual([])
    const d = r.drafts[0]!
    expect(d.domainId).toBe('D1')
    expect(d.examCode).toBe('CCAR-F')
    expect(d.source).toEqual(OWN_SOURCE)
    expect(d.review).toEqual({ status: 'verified' })
    expect(d.refs).toEqual([{ url: 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works', title: 'How tool use works' }])
  })

  it('rejects wrong shapes', () => {
    expect(bad({ taskId: '1.2' })).toMatch(/taskId must be "1.1"/)
    expect(bad({ id: 'x' })).toMatch(/unknown field "id"/)
    expect(bad({ correctOptionIds: ['Z'] })).toMatch(/correctOptionIds must be option ids/)
    expect(bad({ type: 'multiple', selectCount: 2 })).toMatch(/selectCount must equal/)
    expect(bad({ selectCount: 2 })).toMatch(/single-response/)
    expect(bad({ scenarioId: 'nope' })).toMatch(/scenario/)
    expect(bad({ optionRationales: { A: good().optionRationales.A } })).toMatch(/wrong option C needs/)
    expect(bad({ optionRationales: { ...good().optionRationales, B: { en: 'x', ko: 'x' } } })).toMatch(/not a wrong option/)
    expect(bad({ options: [...good().options.slice(0, 2), { id: 'C', text: good().options[0]!.text }] })).toMatch(/same en text/)
    expect(bad({ stem: { en: 'Only English' } })).toMatch(/stem.ko is required/)
  })

  it('applies the text rules of explanation batches', () => {
    expect(bad({ explanation: { en: 'Option B is right.', ko: '`stop_reason`을 봐요.' } })).toMatch(/letter/)
    expect(bad({ explanation: { en: 'Fine.', ko: '`stop_reason`이 있습니다.' } })).toMatch(/register/)
    expect(bad({ explanation: { en: 'It is right — always.', ko: '맞아요.' } })).toMatch(/em dash/)
    expect(bad({ optionRationales: { ...good().optionRationales, A: { en: 'x', ko: '가'.repeat(121) } } })).toMatch(/at most 120/)
  })

  it('needs refs that resolve to a titled page', () => {
    expect(bad({ refs: [] })).toMatch(/at least one fact/)
    expect(bad({ refs: ['f1', 'f1', 'f1', 'f1'] })).toMatch(/at most 3/)
    expect(bad({ refs: ['f9'] })).toMatch(/not in the ledger/)
    expect(checkOwnFile(ctx(), '1.1', [good({ refs: ['f2'] })]).untitled).toEqual(['https://support.claude.com/en/articles/1-untitled'])
    expect(checkOwnFile(ctx(), '1.1', [good({ refs: ['4.3:f1'] })]).errors).toEqual([])
  })

  it('rejects a stem the bank or the file already has', () => {
    const c = ctx(new Map([['what should the loop base its next step on', 'ccar-f-utk-0001']]))
    expect(bad({}, c)).toMatch(/repeats ccar-f-utk-0001/)
    expect(checkOwnFile(ctx(), '1.1', [good(), good({ stem: { en: 'What should the loop base its next step on', ko: '다른 말' } })]).errors.join()).toMatch(/repeats question 1/)
  })
})

describe('mergeOwn', () => {
  const draft = (en: string, task = '1.1') => ({ ...checkOwnFile(ctx(), '1.1', [good({ stem: { en, ko: `${en} 한국어` } })]).drafts[0]!, taskId: task })

  it('numbers new questions in order and is idempotent', () => {
    const a = mergeOwn('ccar-f', [], [draft('First stem?'), draft('Second stem?')])
    expect(a.added).toEqual(['ccar-f-own-0001', 'ccar-f-own-0002'])
    const b = mergeOwn('ccar-f', a.questions, [draft('First stem?'), draft('Second stem?')])
    expect(b.added).toEqual([])
    expect(b.unchanged).toHaveLength(2)
    expect(JSON.stringify(b.questions)).toBe(JSON.stringify(a.questions))
  })

  it('keeps ids when a stem only changes in spacing or case, and never reuses a number', () => {
    const a = mergeOwn('ccar-f', [], [draft('First stem?'), draft('Second stem?')])
    const b = mergeOwn('ccar-f', a.questions, [draft('first  STEM'), draft('Third stem?')])
    expect(b.updated).toEqual(['ccar-f-own-0001']) // same question: only its stem's spelling changed
    expect(b.added).toEqual(['ccar-f-own-0003'])
    expect(b.orphans).toEqual(['ccar-f-own-0002'])
    const c = mergeOwn('ccar-f', b.questions, [draft('first stem?'), draft('Third stem?')], true)
    expect(c.removed).toEqual(['ccar-f-own-0002'])
    expect(mergeOwn('ccar-f', c.questions, [draft('Fourth stem?')]).added).toEqual(['ccar-f-own-0004'])
  })

  it('reports a changed question and leaves other tasks alone', () => {
    const a = mergeOwn('ccar-f', [], [draft('First stem?'), draft('Other task?', '4.6')])
    const changed = { ...draft('First stem?'), explanation: { en: 'New.', ko: '새로워요.' } }
    const b = mergeOwn('ccar-f', a.questions, [changed], true)
    expect(b.updated).toEqual(['ccar-f-own-0001'])
    expect(b.removed).toEqual([])
    expect(b.questions.map((x) => x.id)).toEqual(['ccar-f-own-0001', 'ccar-f-own-0002'])
  })
})

describe('the own file in the tooling', () => {
  it('is left out of the translation tools unless asked for', () => {
    expect(OWN_SLUG).toBe('own')
    expect(loadQuestionFiles('ccar-f').some((f) => f.slug === OWN_SLUG)).toBe(false)
    const withOwn = loadQuestionFiles('ccar-f', true).some((f) => f.slug === OWN_SLUG)
    expect(withOwn).toBe(existsSync(resolve(import.meta.dirname, '../content/ccar-f/questions.own.json')))
  })

  it('add-own-questions --check fails on a bad file and writes nothing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'own-'))
    try {
      writeFileSync(join(dir, '1.1.json'), JSON.stringify([good({ explanation: { en: 'Option B.', ko: '맞아요.' } })]))
      const r = spawnSync(process.execPath, [resolve(import.meta.dirname, '../../scripts/add-own-questions.ts'), '--exam', 'ccar-f', '--dir', dir, '--check'], { encoding: 'utf8' })
      expect(r.status).toBe(1)
      expect(r.stderr).toMatch(/letter/)
      expect(r.stderr).toMatch(/nothing written/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
