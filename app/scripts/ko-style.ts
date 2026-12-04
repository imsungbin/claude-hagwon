/**
 * Korean style lint: flags translationese (번역투) patterns in Korean explanations, option
 * rationales and concept notes. The patterns and the reasoning behind them are in
 * app/docs/writing-ko.md; the rule ids here match the ids in that guide.
 *
 * Flags are hints for a reviewer. Some matches are fine in context, so the lint exits 0 unless
 * you pass --strict.
 *
 * Run from app/ (Node 26 runs .ts directly):
 *   node scripts/ko-style.ts                          # every question bank file
 *   node scripts/ko-style.ts src/content/ccar-f       # a folder, a JSON file or a Markdown file
 *   echo '여러 관심사가 담긴 요청은…' | node scripts/ko-style.ts
 *   node scripts/ko-style.ts --summary                # per-rule counts only
 *   node scripts/ko-style.ts --rule long-sentence,geot-equation
 *   node scripts/ko-style.ts --strict                 # exit 1 if anything is flagged
 *   node scripts/ko-style.ts --self-test              # check every rule against its examples
 *
 * What gets read:
 * - Question bank JSON: `explanation.ko` and `optionRationales.<id>.ko`. Stems and options are
 *   skipped (options use 다체 on purpose). Any other JSON: every string under a `ko` key.
 * - Markdown and plain text: prose lines and table cells. Front matter, fenced code, inline code
 *   and URLs are skipped.
 */
import { fstatSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve } from 'node:path'

export type Rule = {
  /** Stable id, used in output, in --rule and in app/docs/writing-ko.md. */
  id: string
  /** What the rule looks for, in Korean, one line. */
  title: string
  /** How to fix it, in Korean, one line. */
  hint: string
  /** Returns the matched snippets in one sentence (code already masked). */
  find: (sentence: string, opts: LintOptions) => string[]
  /** Self-test: every `flag` sentence must match, no `pass` sentence may. */
  examples: { flag: readonly string[]; pass: readonly string[] }
}

export type LintOptions = {
  /** Longest sentence allowed, counted in characters without spaces. Code spans count as one. */
  maxLength: number
}

export const DEFAULT_OPTIONS: LintOptions = { maxLength: 50 }

const all = (re: RegExp) => (s: string) => [...s.matchAll(re)].map((m) => m[0])

/** Adnominal (관형형) word endings, used to spot modifier piles in front of a noun. */
const ADNOMINAL =
  /(?:하는|되는|하던|된|한|있는|없는|않는|않은|받는|받은|주는|만든|만드는|쓰는|쓴|낸|적인|다른|새로운|맞는|아닌|있던|없던|할|될|담긴|붙은|걸린|남은|나온|보이는|알려진|바뀐|생긴|정한|가진|갖는|적이고)$/
/** Nouns that only look adnominal (권한, 역할). */
const NOT_ADNOMINAL = /^(?:권한|제한|기한|무한|최소한|최대한|역할|분할)$/
/** Bound nouns that follow an adnominal word without making a modifier pile ("~할 수", "~한 것"). */
const BOUND_NOUN = /^(?:것|거|건|걸|게|수|때|데|적|중|뒤|전|후|동안|만큼|대로|채|듯|줄|바|뿐|번|개|일|만|척|셈|편|지|면|김|탓|덕|대신|만큼)/
/** Word endings that close a phrase (case particles, connective endings). */
const CLOSED = /(?:은|는|이|가|을|를|에|로|도|와|과|만|의|고|며|면|서|요)$/
const STRIP = /[,.;:!?()[\]'"“”‘’*…]/g

function modifierStacks(sentence: string): string[] {
  const raw = sentence.split(/\s+/)
  const words = raw.map((w) => w.replace(STRIP, ''))
  // Punctuation after a word ("출력, 구체적인") ends the phrase there.
  const ends = (i: number) => /[,.;:)]$/.test(raw[i] ?? '')
  const isMod = (i: number) => {
    const w = words[i] ?? ''
    const next = words[i + 1] ?? ''
    return w.length >= 2 && /^[가-힣]+$/.test(w) && ADNOMINAL.test(w) && !NOT_ADNOMINAL.test(w) && !ends(i) && next !== '' && !BOUND_NOUN.test(next)
  }
  const found: string[] = []
  for (let i = 0; i < words.length - 2; i++) {
    if (!isMod(i)) continue
    for (let j = i + 1; j <= i + 2; j++) {
      // A particle or comma on a word in between closes the first phrase ("하는 이유는 다른 사람"): no pile.
      if (j > i + 1 && (CLOSED.test(words[j - 1] ?? '') || ends(j - 1))) break
      if (isMod(j)) {
        found.push(words.slice(i, j + 2).join(' '))
        i = j
        break
      }
    }
  }
  return found
}

/** Length without spaces; inline code was already masked to a single character. */
export const sentenceLength = (s: string) => s.replace(/\s+/g, '').length

export const RULES: readonly Rule[] = [
  // ── Sentence shape ──────────────────────────────────────────────────────────
  {
    id: 'long-sentence',
    title: '문장이 길다 (공백 빼고 기준 글자 수 초과)',
    hint: '생각 하나에 문장 하나. 이유, 조건, 결과를 다른 문장으로 나눈다.',
    find: (s, o) => (sentenceLength(s) > o.maxLength ? [`${sentenceLength(s)}자`] : []),
    examples: {
      flag: ['여러 관심사가 담긴 요청은 개별 항목으로 분해하고, 공유 컨텍스트로 조사하고(서로 의존하지 않으면 병렬로), 하나의 통합된 해결로 합쳐요.'],
      pass: ['요청에 문제가 여러 개 섞여 있으면 하나씩 나눠요.'],
    },
  },
  {
    id: 'modifier-stack',
    title: '명사 앞에 수식어가 겹겹이 쌓였다',
    hint: '수식어 하나를 앞 문장이나 "~하는데", "~해서"로 빼고 명사를 먼저 세운다.',
    find: modifierStacks,
    examples: {
      flag: ['모든 개발자의 세션이 자동으로 물려받는 선언적이고 버전 관리되는 제한이 돼요.', '아직 탐색하지 않은 부분을 반영할 수 없는 고정된 사전 체크리스트보다 나아요.'],
      pass: ['개발자마다 세션이 이 설정을 자동으로 물려받아요.', '고칠 수 있는 오류는 바로 돌려줘요.', '원본 문서, 실패한 출력, 구체적인 검증 오류를 넣어요.'],
    },
  },
  {
    id: 'geot-equation',
    title: '"~하는 것은 ~하는 것이에요" 꼴',
    hint: '주어와 동사로 다시 쓴다. "A하면 B하게 돼요"가 아니라 "A하면 B해요".',
    find: all(/[가-힣]+ (?:것은|것이|건) [^.?!]*?(?:것이에요|거예요|것이죠|거죠)/g),
    examples: {
      flag: ['수식이 정확하다고 보장하는 것은 능력을 과장하는 것이에요.', '다시 생성하는 건 운에 맡기는 거예요.'],
      pass: ['수식이 정확하다고 장담하면 능력을 부풀리는 셈이에요.'],
    },
  },
  {
    id: 'geot-subject',
    title: '"~하는 것은/것이/것을"로 동사를 명사로 만들었다',
    hint: '"~하면", "~해서", "~하려면"처럼 연결 어미로 바꾸거나 행위자를 주어로 세운다.',
    find: all(/[가-힣]+(?:는|은|ㄴ|던) (?:것은|것이 |것을|것도)/g),
    examples: {
      flag: ['재무 수치를 검토 없이 완전히 자율에 맡기는 것은 판단을 건너뛰어요.', '같은 입력으로 하나씩 바꾸는 것이 좋아요.'],
      pass: ['재무 수치를 검토 없이 맡기면 판단을 건너뛰어요.', '모든 것이 그대로예요.'],
    },
  },
  {
    id: 'geot-ending',
    title: '문장을 "~하는 거예요"로 끝냈다',
    hint: '동사로 바로 끝낸다. "훑는 거예요"가 아니라 "훑어요". 앞 문장을 받아 풀이할 때만 남긴다.',
    find: all(/[가-힣]+(?:는|은|ㄴ|던|할) (?:거예요|것이에요|거죠)(?=[.?!]|$)/g),
    examples: {
      flag: ['계획할 게 없는 한 줄 변경을 단계로 나누는 거예요.'],
      pass: ['계획할 게 없는 한 줄 변경을 단계로 나눠요.'],
    },
  },
  {
    id: 'paren-aside',
    title: '문장 중간에 괄호로 긴 설명을 끼웠다',
    hint: '괄호 속 내용을 문장으로 풀어 앞이나 뒤에 둔다. 영어 원어 병기, 짧은 예시는 괜찮다.',
    find: (s) => [...s.matchAll(/\(([^()]*)\)/g)].filter((m) => ((m[1] ?? '').match(/[가-힣]/g) ?? []).length >= 6).map((m) => m[0]),
    examples: {
      flag: ['공유 컨텍스트로 조사하고(서로 의존하지 않으면 병렬로), 하나로 합쳐요.'],
      pass: ['확장 사고(extended thinking)를 켜요.', '세 가지(금액, 날짜, ID)를 남겨요.'],
    },
  },

  // ── Nouns and noun-like words ──────────────────────────────────────────────
  {
    id: 'jeok-suffix',
    title: '"-적인/-적으로" 한자어 형용사',
    hint: '구체적으로 대신 딱 집어, 명시적으로 대신 분명히/직접, 결정적으로 대신 항상 같게, 일반적인 대신 흔한. 꼭 필요할 때만 둔다.',
    find: all(/[가-힣]+적(?:인|으로|이고|이지)/g),
    examples: {
      flag: ['사람을 명시적으로 요청하면 바로 넘겨요.', '구체적인 기준을 줘요.'],
      pass: ['사람을 직접 찾으면 바로 넘겨요.', '목적을 적어요.'],
    },
  },
  {
    id: 'abstract-noun',
    title: '"-성/-화" 추상 명사가 주어나 목적어다',
    hint: '"일관성을 보장해요" 대신 "매번 같게 나와요". 상태를 동사나 형용사로 푼다.',
    find: all(/[가-힣]{2,}(?:성|화)(?:을|를|이|가|은|는|과|와|의)(?=\s|$)/g),
    examples: {
      flag: ['산술의 일관성을 보장할 수 없어요.', '정확성은 보장하지 않아요.'],
      pass: ['합계가 매번 맞는다고 장담할 수 없어요.', '세 번 다 성공했어요.', '대화가 길어져요.'],
    },
  },
  {
    id: 'light-verb',
    title: '"추출을 하다", "검증을 수행하다" 같은 명사+하다 덩어리',
    hint: '"추출을 하면" 대신 "추출하면", "검증을 수행해요" 대신 "검증해요".',
    find: all(/[가-힣]{2,}(?:을|를) (?:수행|진행|실시|하면|해요|하고|하는|했)/g),
    examples: {
      flag: ['층화 무작위 표본 추출을 하면 오류율을 재요.', '검증을 수행해요.'],
      pass: ['표본을 층별로 무작위로 뽑으면 오류율을 잴 수 있어요.', '일을 해요.'],
    },
  },
  {
    id: 'hana-ui',
    title: '"하나의", "단일", "여러 개의" 같은 수량+의',
    hint: '"하나의 답으로" 대신 "답 하나로", "두 개의 파일" 대신 "파일 두 개".',
    find: all(/(?:하나의|단일|한 개의|두 개의|세 개의|여러 개의|몇 개의)/g),
    examples: {
      flag: ['하나의 통합된 해결로 합쳐요.', '두 개의 파일을 읽어요.'],
      pass: ['답 하나로 묶어요.', '파일 두 개를 읽어요.'],
    },
  },
  {
    id: 'plural-deul',
    title: '사물 명사에 붙은 복수 "-들"',
    hint: '"이 문제들은" 대신 "두 문제는". 수가 중요하면 숫자를 쓰고, 아니면 뺀다.',
    find: all(/(?<![가-힣])(?!사람들)[가-힣]{2,}들(?:이|을|은|의|에|과|로|도)(?=\s|$|[.,])/g),
    examples: {
      flag: ['이 문제들은 서로 얽혀 있어요.'],
      pass: ['두 문제는 서로 얽혀 있어요.', '사람들이 몰라요.'],
    },
  },
  {
    id: 'pronoun-it',
    title: '"그것", "이것"으로 앞 내용을 받았다',
    hint: '가리키는 명사를 다시 쓰거나 생략한다. 한국어는 주어와 목적어를 자주 뺀다.',
    find: all(/(?:그것|이것|저것)(?:들)?(?:은|이|을|도|으로|에|의|만)?/g),
    examples: {
      flag: ['재개하면 그것을 현재 정보처럼 가져와요.'],
      pass: ['재개하면 지난 결과를 지금 정보처럼 가져와요.'],
    },
  },

  // ── Particles and connectives ──────────────────────────────────────────────
  {
    id: 'edaehan',
    title: '"~에 대한/~에 대해"',
    hint: '"코드베이스에 대한 기존 이해" 대신 "이미 아는 코드베이스". 동사의 목적어로 바꾼다.',
    find: all(/에 대(?:한|해서|해)/g),
    examples: {
      flag: ['남은 것에 대한 신뢰를 회복해요.'],
      pass: ['남은 결과를 다시 믿을 수 있어요.'],
    },
  },
  {
    id: 'wihae',
    title: '"~을 위한/~을 위해"',
    hint: '"~을 위한 패턴" 대신 "~에 쓰는 패턴", "~을 위해" 대신 "~하려고".',
    find: all(/(?:을|를|기) 위(?:한|해서|해)/g),
    examples: {
      flag: ['예측 가능한 리뷰를 위한 패턴이에요.', '중복을 막기 위해 ID를 붙여요.'],
      pass: ['순서가 정해진 리뷰에 쓰는 패턴이에요.', '중복을 막으려고 ID를 붙여요.'],
    },
  },
  {
    id: 'ui-gyeongu',
    title: '"~의 경우", "~경우에는"',
    hint: '"A의 경우 B해요" 대신 "A면 B해요".',
    find: all(/(?<!최악)의 경우|경우에는|경우에(?=\s)/g),
    examples: {
      flag: ['큰 파일의 경우 나눠서 읽어요.'],
      pass: ['파일이 크면 나눠서 읽어요.', '최악의 경우는 마감 직후예요.'],
    },
  },
  {
    id: 'ui-stack',
    title: '"와의/로의/에서의" 또는 "A의 B의"',
    hint: '"기존 프로세스와의 맞물림" 대신 "기존 프로세스와 맞물리지 않아서". 조사+의는 동사로 푼다.',
    find: (s) => [...all(/[가-힣]+(?:와의|과의|로의|으로의|에서의|에의|에게의|로부터의)/g)(s), ...all(/[가-힣]+의 [가-힣]+의 /g)(s)],
    examples: {
      flag: ['기존 프로세스와의 맞물림 때문에 실패해요.', '실제 작업에서의 측정을 대신하지 못해요.', '이의 제기의 근거의 위치를 찾아요.'],
      pass: ['기존 프로세스와 맞물리지 않아서 실패해요.', '실제 작업에서 재 봐야 해요.'],
    },
  },
  {
    id: 'classic-calque',
    title: '번역 문어체 연결: 통해, 의해, 인해, 부터, 있어서, 으로써, 불구하고, 뿐만 아니라, 중 하나',
    hint: '"~를 통해" 대신 "~로", "~에 의해" 대신 능동문, "~함으로써" 대신 "~해서", "~중 하나예요" 대신 "~도 그래요".',
    find: all(/(?:을|를) 통해(?:서)?|에 의(?:해|한)|(?:으로|로) 인(?:해|한)|(?:으로|로)부터|(?:에|데) 있어(?:서는|서)?(?![가-힣])|함으로써|에도 불구하고|뿐만 아니라|(?:가장 [가-힣]+ )?[가-힣]+ 중 하나(?:예요|이에요|입니다)/g),
    examples: {
      flag: ['버전 관리를 통해 공유되지 않아요.', '모델에 의해 생성돼요.', '도입에 있어서 중요해요.', '사람이 확인함으로써 막아요.'],
      pass: ['버전 관리로 공유되지 않아요.', '파일이 저장소에 있어요.', '담당자가 현장에 있어야 해요.'],
    },
  },
  {
    id: 'wa-gateun',
    title: '"~와 같은"',
    hint: '"A와 같은 B" 대신 "A 같은 B". 예시가 하나면 "A처럼".',
    find: all(/[가-힣]+(?:와|과) 같은/g),
    examples: {
      flag: ['금액과 같은 값을 남겨요.'],
      pass: ['금액 같은 값을 남겨요.'],
    },
  },
  {
    id: 'jeuk',
    title: '"즉,"으로 말을 바꿔 덧붙였다',
    hint: '"즉" 앞뒤를 두 문장으로 나누거나, 바꿔 말한 쪽만 남긴다.',
    find: all(/즉,|, 즉 /g),
    examples: {
      flag: ['두 가지 사실, 즉 누가 쓰는지가 답을 정해요.'],
      pass: ['누가 쓰는지가 답을 정해요.'],
    },
  },
  {
    id: 'written-connective',
    title: '해요체 글에 섞인 문어 접속어: 및, 또는, 따라서, 그러므로',
    hint: '"및" 대신 "와/과", "또는" 대신 "나", "따라서" 대신 "그래서".',
    // 따라서 only as a sentence-opening connective; mid-sentence "책임이 따라서" is the verb 따르다.
    find: all(/(?:^|\s)(?:및|또는|그러므로|그러나)(?=\s|,)|(?:^|,\s)따라서(?=\s|,)/g),
    examples: {
      flag: ['권한 및 훅으로 막아요.', '따라서 훅이 맞아요.'],
      pass: ['권한과 훅으로 막아요.', '그래서 훅이 맞아요.', '책임이 따라서 움직여요.'],
    },
  },

  // ── Verbs ──────────────────────────────────────────────────────────────────
  {
    id: 'gajida',
    title: '"가지다/갖다"로 옮긴 have',
    hint: '"ID를 이미 갖고 있을 때" 대신 "ID가 이미 있을 때", "링크를 가진 누구나" 대신 "링크만 있으면 누구나".',
    find: all(/(?:가지고 있|갖고 있|가진 |가지는|가져요|갖는 |갖게 )/g),
    examples: {
      flag: ['유효한 ID를 이미 갖고 있을 때도 검색해요.', '링크를 가진 누구나 열 수 있어요.'],
      pass: ['유효한 ID가 이미 있어도 검색해요.', '링크만 있으면 누구나 열 수 있어요.'],
    },
  },
  {
    id: 'become-causative',
    title: '"~하게 돼요", "~하게 만들어요"',
    hint: '결과를 동사로 바로 쓴다. "우회하게 돼요" 대신 "우회해요", "예측할 수 없게 만들어요" 대신 "예측할 수 없어요".',
    find: all(/[가-힣]+게 (?:돼요|되어요|된다|되고|되면|되는|돼서|만들어요|만들고|만드는|만들면|만들 )/g),
    examples: {
      flag: ['코디네이터를 우회하게 돼요.', '동작을 예측할 수 없게 만들어요.'],
      pass: ['코디네이터를 건너뛰어요.', '동작을 예측할 수 없어요.'],
    },
  },
  {
    id: 'double-passive',
    title: '이중 피동 "~되어지다", "~지게 되다"',
    hint: '"정해져요"나 능동문 하나로 줄인다.',
    find: all(/(?:되어지|되어진|되어져|되어짐|돼진|돼져|[가-힣]+지게 (?:되|돼))/g),
    examples: {
      flag: ['값이 정해지게 돼요.', '결과가 저장되어져요.'],
      pass: ['값이 정해져요.', '결과를 저장해요.'],
    },
  },

  // ── Emphasis and word choice ───────────────────────────────────────────────
  {
    id: 'adverb-calque',
    title: '영어 부사를 옮긴 "여전히", "바로 그", "자체"',
    hint: 'still, exactly, itself를 그대로 옮기지 않는다. 대비가 핵심일 때만 "그래도", "그대로"로 둔다.',
    find: all(/여전히|바로 (?:그|이)(?:런)?(?=\s)|그 자체|[가-힣]* ?자체(?:가|를|는|로|만|의)?(?=\s)/g),
    examples: {
      flag: ['여전히 텍스트 내용을 완료 신호로 써요.', '실패한 세션은 바로 그 호출이 없었던 세션이에요.'],
      pass: ['길이 기준을 붙여도 텍스트 내용으로 끝을 판단해요.'],
    },
  },
  {
    id: 'italic-emphasis',
    title: '영어식 기울임 강조 *말*',
    hint: '한국어는 어순과 "~는", "~만"으로 대비를 만든다. 강조 표시는 지운다.',
    find: all(/(?<![*\w/])\*(?!\*)[가-힣][가-힣 ]{0,18}\*(?!\*)/g),
    examples: {
      flag: ['도구가 실행되기 *전에* 대응시켜요.'],
      pass: ['도구가 실행되기 전에 맞춰 둬요.', '**시험 포인트:** 훅이 맞아요.'],
    },
  },

  // ── Register (explanations, rationales and notes use 해요체) ────────────────
  {
    id: 'register',
    title: '해요체 글에 섞인 합니다체나 다체 문장 끝',
    hint: '해설, 보기 설명, 개념 노트는 "~해요"로 끝낸다. 합니다체는 시험장과 설정 화면에만 쓴다.',
    find: all(/[가-힣]+(?:니다|[는ㄴ]다|이다|었다|았다|했다|있다|없다|한다|된다)(?=[.?!]\s*$|[.?!]?$)/g),
    examples: {
      flag: ['훅이 순서를 보장합니다.', '훅이 순서를 보장한다.'],
      pass: ['훅이 순서를 보장해요.'],
    },
  },
  {
    id: 'exclaim',
    title: '느낌표나 "~네요" 같은 감탄',
    hint: '감탄과 농담은 토리 대사에만 둔다. 해설은 차분하게 끝낸다.',
    find: all(/[가-힣]+(?:네요|군요|죠\?!|!+)|!/g),
    examples: {
      flag: ['정말 중요해요!', '헷갈리기 쉽네요.'],
      pass: ['헷갈리기 쉬워요.'],
    },
  },
  {
    id: 'option-letter',
    title: '보기를 글자로 가리켰다 (A, B…)',
    hint: '앱이 보기 순서를 섞어요. "\'정규식 확장\' 보기"처럼 내용으로 가리킨다.',
    find: all(/(?:보기|선택지|옵션) ?[A-F](?![A-Za-z0-9])|(?<![A-Za-z0-9_])[A-F] ?(?:보기|선택지)/g),
    examples: {
      flag: ['보기 B는 모든 문구를 잡지 못해요.', 'C 보기는 틀려요.'],
      pass: ["'정규식 확장' 보기는 모든 문구를 잡지 못해요.", '개발자 A가 표준을 적었어요.'],
    },
  },
]

// ── Text handling ────────────────────────────────────────────────────────────

/** Mask inline code and drop URLs so rules never match inside identifiers. */
export function mask(text: string): string {
  return text
    .replace(/`[^`\n]*`/g, '□')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
}

export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.?!])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => /[가-힣]/.test(s))
}

export type Finding = { rule: string; match: string; sentence: string }

export function lintText(text: string, opts: LintOptions = DEFAULT_OPTIONS, rules: readonly Rule[] = RULES): Finding[] {
  const out: Finding[] = []
  for (const raw of splitSentences(mask(text))) {
    // Headings, list labels and "참고:" lines are not prose sentences.
    const sentence = raw.replace(/^(?:#+\s*|[-*]\s+|\d+\.\s+|>\s*)/, '')
    for (const rule of rules) {
      for (const match of rule.find(sentence, opts)) out.push({ rule: rule.id, match, sentence })
    }
  }
  return out
}

export type Unit = { file: string; group: string; where: string; text: string }

const QUESTION_SKIP = new Set(['stem', 'options'])

/** Korean text units from one JSON document. Question bank files yield explanations and rationales. */
export function unitsFromJson(data: unknown, file: string, group: string): Unit[] {
  const units: Unit[] = []
  const walk = (node: unknown, path: string, label: string) => {
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, `${path}[${i}]`, label))
      return
    }
    if (!node || typeof node !== 'object') return
    const obj = node as Record<string, unknown>
    const id = typeof obj.id === 'string' && 'explanation' in obj ? obj.id : undefined
    for (const [k, v] of Object.entries(obj)) {
      if (id && QUESTION_SKIP.has(k)) continue
      const here = id ? `${id} ${k}` : label ? `${label}.${k}` : k
      if (k === 'ko' && typeof v === 'string') units.push({ file, group, where: label || path, text: v })
      else if (id && k === 'optionRationales' && v && typeof v === 'object') {
        for (const [opt, r] of Object.entries(v as Record<string, unknown>)) walk(r, `${path}.${k}.${opt}`, `${id} rationale.${opt}`)
      } else walk(v, `${path}.${k}`, here)
    }
  }
  walk(data, '$', '')
  return units
}

/** Korean text units from Markdown or plain text: one per paragraph line or table cell. */
export function unitsFromMarkdown(text: string, file: string, group: string): Unit[] {
  const units: Unit[] = []
  const lines = text.split('\n')
  let inFence = false
  let i = 0
  if (lines[0]?.trim() === '---') {
    i = lines.findIndex((l, n) => n > 0 && l.trim() === '---') + 1
  }
  for (; i < lines.length; i++) {
    const line = lines[i] ?? ''
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence || !/[가-힣]/.test(line) || /^\s*#{1,6}\s/.test(line)) continue
    // Fact markers ({f1 f2}, {2.1:f4}) are not prose.
    const prose = line.replace(/\s*\{(?:\d+\.\d+:)?f\d+(?:\s+(?:\d+\.\d+:)?f\d+)*\}/g, '')
    // A bold label that opens a bullet ("- **이름.** 이유") is its own unit, not part of the first sentence.
    const label = prose.match(/^(\s*[-*+]\s+)\*\*([^*]+)\*\*\s*(.*)$/)
    const cells: string[] = label ? [label[2] ?? '', label[3] ?? ''] : /^\s*\|/.test(prose) ? prose.split('|').slice(1, -1) : [prose]
    for (const cell of cells) if (/[가-힣]/.test(cell)) units.push({ file, group, where: `line ${i + 1}`, text: cell.trim() })
  }
  return units
}

// ── CLI ──────────────────────────────────────────────────────────────────────

const APP = resolve(import.meta.dirname, '..')

function collectFiles(target: string): string[] {
  const st = statSync(target)
  if (st.isFile()) return [target]
  return (readdirSync(target, { recursive: true }) as string[])
    .filter((p) => /(^|[/\\])questions\.[^/\\]+\.json$/.test(p) || /\.(md|txt)$/.test(p))
    .filter((p) => !/(^|[/\\])(node_modules|work|licenses)([/\\]|$)/.test(p))
    .sort()
    .map((p) => join(target, p))
}

function groupOf(file: string): string {
  const rel = relative(join(APP, 'src/content'), file)
  if (!rel.startsWith('..')) return rel.split(/[/\\]/)[0] ?? basename(dirname(file))
  return basename(dirname(file))
}

function unitsFromFile(file: string): Unit[] {
  const text = readFileSync(file, 'utf8')
  const group = groupOf(file)
  const where = relative(process.cwd(), file)
  if (extname(file) === '.json') return unitsFromJson(JSON.parse(text), where, group)
  return unitsFromMarkdown(text, where, group)
}

function selfTest(): number {
  let failures = 0
  const ids = new Set<string>()
  for (const rule of RULES) {
    if (ids.has(rule.id)) {
      console.error(`✗ duplicate rule id ${rule.id}`)
      failures++
    }
    ids.add(rule.id)
    for (const s of rule.examples.flag) {
      if (!lintText(s, DEFAULT_OPTIONS, [rule]).length) {
        console.error(`✗ ${rule.id}: should flag «${s}»`)
        failures++
      }
    }
    for (const s of rule.examples.pass) {
      const hits = lintText(s, DEFAULT_OPTIONS, [rule])
      if (hits.length) {
        console.error(`✗ ${rule.id}: should pass «${s}» (matched «${hits[0]?.match}»)`)
        failures++
      }
    }
  }
  // Extraction: bank JSON keeps explanations and rationales, skips stems and options.
  const bank = [
    {
      id: 'x-0001',
      stem: { en: 'Q', ko: '질문인가요?' },
      options: [{ id: 'A', text: { en: 'a', ko: '보기다' } }],
      explanation: { en: 'E', ko: '해설이에요.' },
      optionRationales: { A: { en: 'r', ko: '설명이에요.' } },
    },
  ]
  const units = unitsFromJson(bank, 'bank.json', 'test')
  const got = units.map((u) => `${u.where}=${u.text}`).join('|')
  if (got !== 'x-0001 explanation=해설이에요.|x-0001 rationale.A=설명이에요.') {
    console.error(`✗ JSON extraction: got ${got}`)
    failures++
  }
  // Markdown: code is skipped, code spans never match.
  const md = unitsFromMarkdown('---\ntitle: 제목이다\n---\n# 노트\n```\n그것을 가진다\n```\n`여전히` 값은 그대로예요.\n', 'n.md', 'test')
  const mdHits = md.flatMap((u) => lintText(u.text))
  if (md.length !== 1 || mdHits.length) {
    console.error(`✗ Markdown extraction: ${md.length} units, hits ${mdHits.map((h) => h.rule).join(',')}`)
    failures++
  }
  // Markdown: bold label of a trap bullet is separate; markers and headings are not prose.
  const trap = unitsFromMarkdown('## 함정\n\n- **이름은 꽤 길게 적어 둔 라벨이에요.** 이유는 짧아요. {f1 f2}\n', 't.md', 'test')
  if (trap.length !== 2 || trap[1]?.text !== '이유는 짧아요.') {
    console.error(`✗ Markdown trap bullet: ${JSON.stringify(trap.map((u) => u.text))}`)
    failures++
  }
  if (sentenceLength(mask('`process_refund`를 불러요.')) !== 6) {
    console.error('✗ code spans should count as one character')
    failures++
  }
  console.log(failures ? `${failures} self-test failure(s)` : `self-test passed: ${RULES.length} rules`)
  return failures ? 1 : 0
}

function main(argv: string[]): number {
  const args = argv.slice(2)
  const flag = (name: string) => args.includes(name)
  const value = (name: string) => {
    const i = args.findIndex((a) => a === name || a.startsWith(`${name}=`))
    if (i < 0) return undefined
    const a = args[i] ?? ''
    return a.includes('=') ? a.slice(a.indexOf('=') + 1) : args[i + 1]
  }
  if (flag('--help') || flag('-h')) {
    console.log(readFileSync(import.meta.filename, 'utf8').split('*/')[0])
    return 0
  }
  if (flag('--self-test')) return selfTest()

  const opts: LintOptions = { maxLength: Number(value('--max-length') ?? DEFAULT_OPTIONS.maxLength) }
  const only = value('--rule')?.split(',')
  const unknown = only?.filter((id) => !RULES.some((r) => r.id === id))
  if (unknown?.length) {
    console.error(`unknown rule id(s): ${unknown.join(', ')}. Known: ${RULES.map((r) => r.id).join(', ')}`)
    return 2
  }
  const rules = only ? RULES.filter((r) => only.includes(r.id)) : RULES
  const valued = new Set(['--max-length', '--rule'])
  const targets = args.filter((a, i) => !a.startsWith('--') && !valued.has(args[i - 1] ?? ''))

  // stdin when asked with "-" or when text is piped in; otherwise files, defaulting to the bank.
  const piped = (() => {
    try {
      return fstatSync(0).isFIFO()
    } catch {
      return false
    }
  })()
  const units: Unit[] =
    targets.includes('-') || (targets.length === 0 && piped)
      ? unitsFromMarkdown(readFileSync(0, 'utf8'), 'stdin', 'stdin')
      : (targets.length ? targets.map((t) => resolve(t)).flatMap(collectFiles) : collectFiles(join(APP, 'src/content')).filter((f) => f.endsWith('.json'))).flatMap(unitsFromFile)

  const summaryOnly = flag('--summary')
  const counts = new Map<string, Map<string, number>>()
  const groups = new Set<string>()
  let sentences = 0
  let flagged = 0
  let lastFile = ''
  for (const u of units) {
    groups.add(u.group)
    sentences += splitSentences(mask(u.text)).length
    const hits = lintText(u.text, opts, rules)
    if (!hits.length) continue
    for (const h of hits) {
      const byGroup = counts.get(h.rule) ?? new Map<string, number>()
      byGroup.set(u.group, (byGroup.get(u.group) ?? 0) + 1)
      counts.set(h.rule, byGroup)
      flagged++
    }
    if (summaryOnly) continue
    if (u.file !== lastFile) {
      console.log(`\n${u.file}`)
      lastFile = u.file
    }
    console.log(`  ${u.where}`)
    for (const h of hits) console.log(`    [${h.rule}] «${h.match}»  ${h.sentence.length > 70 ? `${h.sentence.slice(0, 70)}…` : h.sentence}`)
  }

  const cols = [...groups].sort()
  const pad = Math.max(...rules.map((r) => r.id.length), 5)
  console.log(`\n${'rule'.padEnd(pad)}  ${'total'.padStart(6)}${cols.map((c) => c.padStart(9)).join('')}  title`)
  for (const r of rules) {
    const byGroup = counts.get(r.id)
    const total = byGroup ? [...byGroup.values()].reduce((a, b) => a + b, 0) : 0
    console.log(`${r.id.padEnd(pad)}  ${String(total).padStart(6)}${cols.map((c) => String(byGroup?.get(c) ?? 0).padStart(9)).join('')}  ${r.title}`)
  }
  console.log(`\n${flagged} flag(s) in ${units.length} text(s), ${sentences} sentence(s). Flags are hints; see app/docs/writing-ko.md.`)
  return flag('--strict') && flagged > 0 ? 1 : 0
}

if (import.meta.main) process.exit(main(process.argv))
