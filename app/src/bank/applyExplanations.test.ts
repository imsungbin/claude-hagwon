import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { applyPlan, checkBatch, parseFactId, styleErrors, type Ctx, type State } from '../../scripts/lib/explanations.ts'
import { applyResolution, checkResolutions } from '../../scripts/lib/resolutions.ts'
import type { Question } from '../data/types.ts'

const q = (over: Partial<Question> = {}): Question => ({
  id: 'ccar-f-aid-0001',
  examCode: 'CCAR-F',
  domainId: 'D1',
  taskId: '1.1',
  type: 'single',
  selectCount: 1,
  stem: { en: 'Stem', ko: '문제' },
  options: ['A', 'B', 'C', 'D'].map((id) => ({ id, text: { en: `Option ${id}`, ko: `보기 ${id}` } })),
  correctOptionIds: ['B'],
  explanation: { en: 'Use `stop_reason` and 3 retries.', ko: '`stop_reason`을 봐요.' },
  optionRationales: { A: { en: 'Fails because X.', ko: 'X 때문에 실패해요.' } },
  source: { name: 'n', url: 'https://example.com', license: 'MIT', author: 'a', originalId: 'Q1' },
  review: { status: 'verified' },
  ...over,
})

const ledger = (task: string) =>
  task === '1.1' || task === '2.1'
    ? {
        facts: new Map([
          ['f1', 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works.md'],
          ['f2', 'https://code.claude.com/docs/en/agent-sdk/agent-loop.md#loop'],
          ['f3', 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works'],
          ['f4', 'https://example.com/not-official'],
          ['f5', 'https://support.claude.com/en/articles/1-untitled'],
        ]),
        titles: new Map([
          ['https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works', 'How tool use works'],
          ['https://code.claude.com/docs/en/agent-sdk/agent-loop', 'How the agent loop works'],
        ]),
      }
    : undefined

const ctx = (qs: Question[] = [q()]): Ctx => ({ exam: 'ccar-f', questions: new Map(qs.map((x) => [x.id, x])), ledger, extraTitles: new Map() })

const good = () => ({
  'ccar-f-aid-0001': {
    ko: {
      explanation: '`stop_reason`을 보고 3번까지 다시 시도해요.',
      rationales: { A: 'X 때문에 실패해요.', C: '입력을 바꾸지 않아서 같은 결과가 나와요.', D: '재시도 횟수와 상관없는 이야기예요.' },
    },
    en: { rationales: { C: 'Does not change the input.', D: 'Unrelated to retries.' } },
    refs: ['f1', 'f2', 'f3'],
    flag: 'check this',
  },
})

describe('checkBatch', () => {
  it('accepts a good entry and plans refs by page, without .md, at most once per page', () => {
    const r = checkBatch(ctx(), '1.1', good())
    expect(r.errors).toEqual([])
    expect(r.plans).toHaveLength(1)
    expect(r.plans[0]!.refs).toEqual([
      { url: 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works', title: 'How tool use works' },
      { url: 'https://code.claude.com/docs/en/agent-sdk/agent-loop#loop', title: 'How the agent loop works' },
    ])
    expect(r.plans[0]!.flag).toBe('check this')
    expect(r.untitled).toEqual([])
  })

  it('counts refs whose page has no known title instead of inventing one', () => {
    const b = good()
    b['ccar-f-aid-0001'].refs = ['f5']
    expect(checkBatch(ctx(), '1.1', b).untitled).toEqual(['https://support.claude.com/en/articles/1-untitled'])
  })

  const bad = (mutate: (b: ReturnType<typeof good>['ccar-f-aid-0001']) => void, qs?: Question[], task = '1.1') => {
    const b = good()
    mutate(b['ccar-f-aid-0001'])
    return checkBatch(ctx(qs), task, b).errors.join('\n')
  }

  it('rejects ids that are unknown, in another task, or needs-fix, and missing questions', () => {
    expect(checkBatch(ctx(), '1.1', { 'ccar-f-aid-9999': {} }).errors.join()).toMatch(/no question with this id/)
    expect(checkBatch(ctx(), '1.1', { 'ccar-f-aid-9999': {} }).errors.join()).toMatch(/missing/)
    expect(bad(() => {}, [q({ taskId: '1.2' })])).toMatch(/belongs to task 1.2/)
    expect(bad(() => {}, [q({ review: { status: 'needs-fix' } })])).toMatch(/needs-fix/)
  })

  it('task "none" takes exactly the questions without a taskId and only cross-task refs', () => {
    const none = (refs: string[], taskId?: string) => {
      const b = good()
      b['ccar-f-aid-0001'].refs = refs
      return checkBatch(ctx([q({ taskId })]), 'none', b).errors.join('\n')
    }
    expect(none(['1.1:f1', '2.1:f2'])).toBe('')
    expect(none(['f1'])).toMatch(/needs a task prefix/)
    expect(none(['1.1:f1'], '1.1')).toMatch(/belongs to task 1.1, not none/)
    expect(checkBatch(ctx([q({ taskId: undefined })]), 'none', {}).errors.join()).toMatch(/missing/)
  })

  it('requires ko.rationales to be wrong options, and every wrong option to end up with Korean', () => {
    expect(bad((e) => delete (e.ko.rationales as Record<string, string>).C)).toMatch(/wrong option C would have no Korean rationale/)
    expect(bad((e) => ((e.ko.rationales as Record<string, string>).B = 'x'))).toMatch(/not a wrong option/)
  })

  it('allows en.rationales only for options without English, and requires them for those', () => {
    expect(bad((e) => ((e.en.rationales as Record<string, string>).A = 'again'))).toMatch(/already has an English rationale/)
    expect(bad((e) => delete (e.en.rationales as Record<string, string>).D)).toMatch(/wrong option D has no English rationale/)
  })

  it('checks style: letters, dashes, arrows, register, length', () => {
    expect(bad((e) => ((e.ko.rationales as Record<string, string>).C = '보기 B와 같아요.'))).toMatch(/letter/)
    expect(bad((e) => ((e.ko.rationales as Record<string, string>).C = 'A는 틀려요.'))).toMatch(/letter/)
    expect(bad((e) => (e.ko.explanation = '이렇게 해요 — 그래서요.'))).toMatch(/em dash/)
    expect(bad((e) => ((e.en.rationales as Record<string, string>).C = 'It maps A -> B.'))).toMatch(/arrow/)
    expect(bad((e) => (e.ko.explanation = '이렇게 하세요.'))).toMatch(/register/)
    expect(bad((e) => ((e.ko.rationales as Record<string, string>).C = '가'.repeat(121)))).toMatch(/at most 120/)
    expect(styleErrors('`A`는 식별자예요.', true)).toEqual([])
    const own = '공급업체 A가 안전하다고 증명해 줘. 개발자 B는 달라요.'
    expect(styleErrors('공급업체 A가 안전하지 않아요.', true, own)).toEqual([])
    expect(styleErrors('A가 정답이에요.', true, own).join()).toMatch(/letter/)
    expect(styleErrors('공급업체 B가 아니에요.', true, own).join()).toMatch(/letter/) // phrase not in the question
    expect(styleErrors('보기 A는 틀려요.', true, '보기 A는 아니에요 공급업체 A')).not.toEqual([])
    expect(styleErrors('Vendor A or B would do.', false, 'Vendor A and B')).not.toEqual([])
    expect(styleErrors('It is not option A.', false, 'Vendor A')).not.toEqual([])
    const stem = '도구 설명이 "고객 정보를 조회합니다"라고 되어 있어요.'
    expect(styleErrors('설명이 "고객 정보를 조회합니다"라서 헷갈려요.', true, stem)).toEqual([])
    expect(styleErrors('설명이 “고객 정보를 조회합니다”라서 헷갈려요.', true, stem)).toEqual([])
    expect(styleErrors("설명이 '고객 정보를 조회합니다'라서 헷갈려요.", true, stem)).toEqual([])
    expect(styleErrors('설명이 "주문을 조회합니다"라서 헷갈려요.', true, stem).join()).toMatch(/register/) // not in the question
    expect(styleErrors('설명이 "고객 정보를 조회합니다"라서 헷갈렸습니다.', true, stem).join()).toMatch(/register/) // outside the quote
    expect(styleErrors('고객 정보를 조회합니다.', true, stem).join()).toMatch(/register/) // unquoted
    const src = '[출처: Building effective agents — https://www.anthropic.com/engineering/building-effective-agents]'
    expect(styleErrors(`답은 이거예요.\n\n${src}`, true)).toEqual([])
    expect(styleErrors('[Source: Usage Policy — https://www.anthropic.com/legal/aup]', false)).toEqual([])
    expect(styleErrors(`답은 이거예요 — 정말로.\n${src}`, true).join()).toMatch(/em dash/)
  })

  it('checks fact ids against the ledger and the official list', () => {
    expect(bad((e) => (e.refs = ['f99']))).toMatch(/not in the ledger/)
    expect(bad((e) => (e.refs = ['f4']))).toMatch(/not on the official list/)
    expect(bad((e) => (e.refs = ['9.9:f1']))).toMatch(/no ledger for task 9.9/)
    expect(bad((e) => (e.refs = ['x']))).toMatch(/not a fact id/)
    expect(bad((e) => (e.refs = ['f1', 'f2', 'f3', 'f5']))).toMatch(/at most 3/)
    expect(checkBatch(ctx(), '1.1', { 'ccar-f-aid-0001': { ...good()['ccar-f-aid-0001'], refs: ['2.1:f1'] } }).errors).toEqual([])
    expect(parseFactId('2.1:f4', '1.1')).toEqual({ task: '2.1', fact: 'f4' })
  })
})

describe('omitted means kept, and en.explanation', () => {
  it('keeps the existing Korean when ko.explanation or a rationale is left out, if the bank already has it', () => {
    const base = q({ optionRationales: { A: { en: 'a', ko: '가' }, C: { en: 'c', ko: '다' }, D: { en: 'd', ko: '라' } } })
    const r = checkBatch(ctx([base]), '1.1', { [base.id]: { ko: { rationales: { A: '새 설명이에요.' } } } })
    expect(r.errors).toEqual([])
    const s: State = {
      questions: new Map([[base.id, base]]),
      overlay: { [base.id]: { stem: 's', options: {}, explanation: 'keep me', optionRationales: { A: 'old', C: '다', D: '라' }, review: { status: 'verified' } } },
      review: {},
    }
    applyPlan(s, r.plans[0]!)
    expect(s.overlay[base.id]!.explanation).toBe('keep me')
    expect(s.overlay[base.id]!.optionRationales).toEqual({ A: '새 설명이에요.', C: '다', D: '라' })
  })

  const withEdit = (extra: object) => {
    const base = q({
      explanation: { en: 'One. A high-yield trap that candidates notice less. Two.', ko: '하나.' },
      optionRationales: { A: { en: 'a', ko: '가' }, C: { en: 'c', ko: '다' }, D: { en: 'd', ko: '라' } },
    })
    return { base, r: checkBatch(ctx([base]), '1.1', { [base.id]: { ko: {}, ...extra } }) }
  }

  it('allows an English explanation edit only with a flag and only as a removal, and stores a minimal edit', () => {
    expect(withEdit({ en: { explanation: 'One. Two.' } }).r.errors.join()).toMatch(/only together with a flag/)
    expect(withEdit({ en: { explanation: 'One. A high-yield trap that candidates notice less. Two. More.' }, flag: 'x' }).r.errors.join()).toMatch(/shorter/)
    const { base, r } = withEdit({ en: { explanation: 'One. Two.' }, flag: 'exam claim' })
    expect(r.errors).toEqual([])
    expect(r.enEdits).toHaveLength(1)
    const s: State = {
      questions: new Map([[base.id, base]]),
      overlay: { [base.id]: { stem: 's', options: {}, explanation: 'k', optionRationales: { A: '가', C: '다', D: '라' }, review: { status: 'verified' } } },
      review: {},
    }
    const original = base.explanation.en
    applyPlan(s, r.plans[0]!)
    expect(base.explanation.en).toBe('One. Two.')
    const edit = s.review['aid:Q1']!.edits![0]!
    expect(original.replace(edit.from, edit.to)).toBe('One. Two.')
    expect(original.split(edit.from).length - 1).toBe(1)
    expect(applyPlan(s, r.plans[0]!)).toBe(false)
  })
})

describe('applyPlan', () => {
  const state = (): State => {
    const question = q()
    return {
      questions: new Map([[question.id, question]]),
      overlay: { [question.id]: { stem: 's', options: {}, explanation: 'old', optionRationales: { A: 'old' }, review: { status: 'verified' } } },
      review: {},
    }
  }

  it('writes Korean to the overlay, English rationales and refs to the bank and the review file, and is idempotent', () => {
    const c = ctx()
    const plan = checkBatch(c, '1.1', good()).plans[0]!
    const s = state()
    expect(applyPlan(s, plan)).toBe(true)
    const question = s.questions.get(plan.id)!
    expect(Object.keys(question.optionRationales!)).toEqual(['A', 'C', 'D'])
    expect(question.optionRationales!.C).toEqual({ en: 'Does not change the input.' })
    expect(question.refs).toHaveLength(2)
    expect(s.overlay[plan.id]!.explanation).toBe('`stop_reason`을 보고 3번까지 다시 시도해요.')
    expect(Object.keys(s.overlay[plan.id]!.optionRationales!)).toEqual(['A', 'C', 'D'])
    expect(s.review['aid:Q1']).toMatchObject({ rationales: { C: 'Does not change the input.', D: 'Unrelated to retries.' } })
    expect(s.review['aid:Q1']!.refs).toHaveLength(2)

    // second run: the bank now has the rationales an earlier run added, and the batch is still valid
    const again = checkBatch({ ...c, questions: s.questions }, '1.1', good(), s.review)
    expect(again.errors).toEqual([])
    const before = JSON.stringify([s.questions, s.overlay, s.review])
    expect(applyPlan(s, again.plans[0]!)).toBe(false)
    expect(JSON.stringify([s.questions, s.overlay, s.review])).toBe(before)
  })

  it('drops refs when the batch gives none and refuses a question with no overlay', () => {
    const s = state()
    const b = good()
    const plan = checkBatch(ctx(), '1.1', b).plans[0]!
    applyPlan(s, plan)
    applyPlan(s, { ...plan, refs: [] })
    expect(s.questions.get(plan.id)!.refs).toBeUndefined()
    expect(s.review['aid:Q1']!.refs).toBeUndefined()
    delete s.overlay[plan.id]
    expect(() => applyPlan(s, plan)).toThrow(/no Korean overlay/)
  })
})

describe('apply-explanations --check', () => {
  it('fails on a batch with an unknown id and writes nothing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'batch-'))
    try {
      writeFileSync(join(dir, '1.1.json'), JSON.stringify({ 'ccar-f-aid-9999': {} }))
      const r = spawnSync(process.execPath, [resolve(import.meta.dirname, '../../scripts/apply-explanations.ts'), '--exam', 'ccar-f', '--dir', dir, '--check'], { encoding: 'utf8' })
      expect(r.status).toBe(1)
      expect(r.stderr).toMatch(/no question with this id/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('resolutions', () => {
  const base = () =>
    q({
      explanation: { en: 'It is B. Candidates notice less.', ko: '답은 B예요.' },
      optionRationales: { A: { en: 'Wrong because Y.', ko: 'Y 때문에 틀려요.' }, C: { en: 'c', ko: '다' }, D: { en: 'd', ko: '라' } },
    })
  const st = (b: Question): State => ({
    questions: new Map([[b.id, b]]),
    overlay: { [b.id]: { stem: 's', options: {}, explanation: 'old', optionRationales: { A: 'Y 때문에 틀려요.', C: '다', D: '라' }, review: { status: 'verified' } } },
    review: {},
  })

  it('replaces existing English as edits, composes with earlier edits, sets needs-fix, and is idempotent', () => {
    const b = base()
    const c = checkResolutions(ctx([b]), {
      [b.id]: {
        en: { explanation: 'It is B.', rationales: { A: 'Wrong because Z.' } },
        ko: { explanation: '답은 B예요.' },
        status: 'needs-fix',
        note: '키가 문서와 어긋나요 (f1)',
        reason: 'exam claim removed; rationale named another defect',
        refs: ['f1'],
      },
    })
    expect(c.errors).toEqual([])
    const s = st(b)
    s.review['aid:Q1'] = { edits: [{ field: 'explanation', from: 'zzz', to: 'yyy' }] }
    const r = applyResolution(s, c.plans[0]!)
    expect(r.changed).toBe(true)
    expect(r.english).toHaveLength(2)
    expect(b.explanation.en).toBe('It is B.')
    expect(b.optionRationales!.A!.en).toBe('Wrong because Z.')
    const edits = s.review['aid:Q1']!.edits!
    expect(edits).toHaveLength(3)
    expect('It is B. Candidates notice less.'.replace(edits[1]!.from, edits[1]!.to)).toBe('It is B.')
    expect(s.overlay[b.id]!.review).toMatchObject({ status: 'needs-fix', notes: '키가 문서와 어긋나요 (f1)' })
    expect(applyResolution(s, c.plans[0]!).changed).toBe(false)
  })

  it('requires a reason with English changes and a note with needs-fix, and refuses stems, options and keys', () => {
    const b = base()
    const run = (entry: object) => checkResolutions(ctx([b]), { [b.id]: entry }).errors.join('\n')
    expect(run({ en: { explanation: 'x' } })).toMatch(/reason is required/)
    expect(run({ status: 'needs-fix' })).toMatch(/requires a note/)
    expect(run({ status: 'verified', note: 'x' })).toMatch(/may only be "needs-fix"/)
    expect(run({ stem: { en: 'x' } })).toMatch(/cannot be changed/)
    expect(run({ correctOptionIds: ['A'] })).toMatch(/cannot be changed/)
    expect(run({ en: { options: {} }, reason: 'r' })).toMatch(/only explanation and rationales/)
    expect(run({ en: { rationales: { B: 'the correct one' } }, reason: 'r' })).toMatch(/not a wrong option/)
    expect(run({ en: { rationales: { A: 'maps A -> B' } }, reason: 'r' })).toMatch(/arrow/)
    expect(run({ ko: { rationales: { C: '보기 B와 같아요.' } } })).toMatch(/letter/)
    expect(run({ ko: { rationales: { C: '가'.repeat(121) } } })).toMatch(/at most 120/)
    expect(checkResolutions(ctx(), { 'ccar-f-aid-9999': {} }).errors.join()).toMatch(/no question with this id/)
  })

  it('fails when a wrong option would still lack a language', () => {
    const b = q({ optionRationales: { A: { en: 'a' } } })
    const e = checkResolutions(ctx([b]), { [b.id]: { ko: { explanation: '답이에요.' } } }).errors.join('\n')
    expect(e).toMatch(/option A would have no Korean rationale/)
    expect(e).toMatch(/option C would have no English rationale/)
  })
})
