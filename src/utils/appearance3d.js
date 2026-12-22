// 착의(contracts/alerts.md appearance)를 3D 인형 설정으로 바꾼다. 색은 문장에서 찾지 않고 서버가 준 colorKey로만 고른다.
// 색 키는 서버 appearance/lexicon.json의 colors와 같다.
const COLORS = {
  teal: '#1f8a8a',
  navy: '#1f2a4a',
  skyblue: '#7cb8e8',
  blue: '#2f6fdc',
  denim: '#3b5b8c',
  red: '#d23a3a',
  orange: '#f08a24',
  yellow: '#f2c94c',
  green: '#3c9a5f',
  khaki: '#6b6b3a',
  purple: '#7b4fc9',
  pink: '#f19ac0',
  brown: '#7a5230',
  beige: '#d9c3a0',
  gray: '#5f646d', // 미상 회색과 헷갈리지 않게 더 어둡게 둔다
  white: '#f2f2f2',
  black: '#24262b',
}

// 미상 부위 (스토리보드 v2)
const UNKNOWN = '#9CA3AF'
// 옷으로 가려지지 않는 마네킹 몸. 피부색·머리색은 원문에 근거가 없으므로 재현하지 않는다
const MANNEQUIN = '#d8d4cc'

const WIDTHS = { THIN: 0.85, AVERAGE: 1, HEAVY: 1.2 }

// 마네킹 모형(GLB)의 체형 변형 가중치 (006 data-model FigureSpec.morph). 보통·미상은 기본 모형 그대로다
const MORPHS = {
  THIN: { THIN: 1, HEAVY: 0 },
  AVERAGE: { THIN: 0, HEAVY: 0 },
  HEAVY: { THIN: 0, HEAVY: 1 },
}

// 연령 구간과 기준 키(cm). 모형 높이가 기준 키와 같다 (006 FR-014, data-model AgeGroup)
export const AGE_GROUPS = {
  INFANT: { max: 6, baseCm: 102, dir: 'infant' },
  CHILD: { max: 12, baseCm: 134, dir: 'child' },
  TEEN: { max: 18, baseCm: 160, dir: 'teen' },
  ADULT: { max: 64, baseCm: 170, dir: 'adult' },
  SENIOR: { max: 120, baseCm: 158, dir: 'senior' },
}

// 정수 0~120만 나이로 본다. 0세는 미상이 아니라 유아다 (006 FR-015)
export function ageGroupOf(age) {
  if (!Number.isInteger(age) || age < 0 || age > 120) return null
  return Object.keys(AGE_GROUPS).find((k) => age <= AGE_GROUPS[k].max)
}

const colorOf = (garment) => COLORS[garment?.colorKey] ?? UNKNOWN

// 원문의 종류 단어를 의상 파츠에 맞춘다. 응답에는 품목 키가 없어 서버 사전(appearance/lexicon.json)의 품목 단어와
// 화면 단어(벙거지, 크로스백, 손가방, 하이힐, 로퍼, 고무신, 외투 등)로 본다 (006 FR-026).
// 칸마다 [키, 단어] 목록은 밖에 보이는 옷이 앞이다. 한 칸에 여럿이면 앞선 키 하나만 입힌다 (006 FR-027).
// gray는 파츠가 없는 단어라, 그 단어만 있으면 그 부위만 회색 기본 파츠다 (006 FR-006).
const SLOTS = {
  top: {
    fallback: 'long',
    gray: [],
    rules: [
      ['longpuffer', ['롱패딩']],
      ['puffer', ['패딩점퍼', '패딩']],
      ['coat', ['코트']],
      ['jacket', ['자켓', '재킷', '외투']],
      ['jumper', ['점퍼', '잠바', '바람막이']],
      ['cardigan', ['가디건', '카디건']],
      ['vest', ['조끼']],
      ['dress', ['원피스']],
      ['uniform', ['교복']],
      ['ziphood', ['후드집업']],
      ['hoodie', ['후드티셔츠', '후드티', '후드']],
      ['sweater', ['스웨터', '니트']],
      ['shirt', ['셔츠', '남방']],
      ['sleeveless', ['민소매', '나시']],
      ['tee', ['반팔티셔츠', '반팔티', '반소매', '반팔']],
      ['long', ['긴팔티셔츠', '긴팔티', '긴소매', '긴팔', '티셔츠', '맨투맨', '트레이닝복']],
    ],
  },
  bottom: {
    fallback: 'pants',
    gray: ['교복'],
    rules: [
      ['dress', ['원피스']],
      ['skirt', ['치마', '스커트']],
      ['shorts', ['반바지']],
      ['leggings', ['레깅스']],
      ['training', ['트레이닝복', '트레이닝바지', '츄리닝', '추리닝']],
      ['jeans', ['청바지', '데님바지']],
      ['slacks', ['슬랙스', '면바지']],
      ['pants', ['긴바지', '바지']],
    ],
  },
  shoes: {
    fallback: 'sneakers',
    gray: ['고무신'],
    rules: [
      ['boots', ['부츠', '장화']],
      ['dress_shoes', ['구두', '하이힐', '로퍼']],
      ['crocs', ['크록스']],
      ['sandals', ['샌들']],
      ['slides', ['슬리퍼', '실내화']],
      ['sneakers', ['운동화', '스니커즈']],
    ],
  },
  hat: {
    rules: [
      ['beanie', ['비니', '털모자']],
      ['bucket', ['벙거지', '버킷']],
      ['cap', ['야구모자', '캡모자', '모자']],
    ],
  },
  bag: {
    rules: [
      ['crossbody', ['크로스백']],
      ['handbag', ['손가방', '핸드백']],
      ['backpack', ['백팩', '배낭', '가방']],
    ],
  },
  eyes: {
    rules: [
      ['sunglasses', ['선글라스']],
      ['glasses', ['안경']],
    ],
  },
  mask: { rules: [['mask', ['마스크']]] },
  aid: {
    rules: [
      ['walker', ['보행보조기', '보행기']],
      ['cane', ['지팡이']],
    ],
  },
}

// 원문에서 찾은 키를 우선순위 순서로 돌려준다. 긴 단어부터 맞춰 지워 "티셔츠" 안의 "셔츠", "청바지" 안의 "바지",
// "손가방" 안의 "가방"처럼 짧은 단어가 겹쳐 잡히지 않게 한다
function found(text, rules, extra = []) {
  if (!text) return { keys: [], extra: false }
  const words = [
    ...rules.flatMap(([key, ws]) => ws.map((w) => [key, w])),
    ...extra.map((w) => [null, w]),
  ].sort((a, b) => b[1].length - a[1].length)
  let rest = text
  const hit = new Set()
  let extraHit = false
  for (const [key, w] of words) {
    if (!rest.includes(w)) continue
    rest = rest.split(w).join(' ')
    if (key === null) extraHit = true
    else hit.add(key)
  }
  return { keys: rules.map(([key]) => key).filter((k) => hit.has(k)), extra: extraHit }
}

function slotOf(text, { fallback, gray, rules }) {
  const { keys, extra } = found(text, rules, gray)
  if (keys.length) return [keys[0], false, keys]
  return [fallback, extra, keys]
}

const featureOf = (text, slot) => found(text, SLOTS[slot].rules).keys[0] ?? null

const TOP_ORDER = SLOTS.top.rules.map(([k]) => k)
const before = (a, b) => TOP_ORDER.indexOf(a) < TOP_ORDER.indexOf(b)

export function outfitOf(a) {
  const { top, bottom, shoes, features } = a ?? {}
  let [topKey, topGray] = slotOf(top?.text, SLOTS.top)
  let [bottomKey, bottomGray, bottomKeys] = slotOf(bottom?.text, SLOTS.bottom)
  const [shoesKey, shoesGray] = slotOf(shoes?.text, SLOTS.shoes)
  // 원피스는 상의 자리에 입고 하의 대신 다리를 보인다. 하의 칸의 원피스는 상의 칸에 원피스보다 앞선 옷이 없을 때만
  // 상의 자리를 차지하고, 밀리면 하의 칸의 다른 종류나 회색 긴바지다 (006 Edge Cases)
  let dressColorFrom = null
  const topFound = found(top?.text, SLOTS.top.rules).keys.length > 0
  if (topKey === 'dress') {
    dressColorFrom = 'top'
  } else if (bottomKey === 'dress') {
    if (topFound && before(topKey, 'dress')) {
      const others = bottomKeys.filter((k) => k !== 'dress')
      bottomKey = others[0] ?? 'pants'
      bottomGray = !others.length
    } else {
      topKey = 'dress'
      topGray = false
      dressColorFrom = 'bottom'
    }
  }
  if (topKey === 'dress') {
    bottomKey = 'legs'
    bottomGray = false
  }
  const aid = featureOf(features, 'aid')
  let bag = featureOf(features, 'bag')
  // 보행기는 두 손을 쓰므로 손가방은 칩으로만 보여 준다 (006 FR-027)
  if (aid === 'walker' && bag === 'handbag') bag = null
  return {
    top: topKey,
    topGray,
    bottom: bottomKey,
    bottomGray,
    shoes: shoesKey,
    shoesGray,
    dressColorFrom,
    hat: featureOf(features, 'hat'),
    bag,
    eyes: featureOf(features, 'eyes'),
    mask: featureOf(features, 'mask'),
    aid,
  }
}

function shoesKindOf(outfit) {
  if (outfit.shoesGray) return 'other'
  return outfit.shoes
}

export function figureSpec(a, age = null) {
  const { top, bottom, shoes, bodyType, heightCm } = a ?? {}
  const outfit = outfitOf(a)
  const group = ageGroupOf(age)
  const ageGroup = group ?? 'ADULT'
  const level = MORPHS[bodyType?.level] ? bodyType.level : 'AVERAGE'
  const spec = {
    ageGroup,
    ageUnknown: group === null,
    // 마네킹 키 배율: 고른 연령 모형의 기준 키 대비 한 번만 (006 FR-016)
    modelScale: heightCm ? Math.min(Math.max(heightCm, 40), 210) / AGE_GROUPS[ageGroup].baseCm : 1,
    level,
    outfit,
    // width는 도형 인형에만 쓴다. 마네킹은 morph로 한 번만 반영한다 (006 FR-004)
    width: WIDTHS[bodyType?.level] ?? 1,
    morph: { ...(MORPHS[bodyType?.level] ?? MORPHS.AVERAGE) },
    shoesKind: shoesKindOf(outfit),
    height: heightCm ? Math.min(Math.max(heightCm / 170, 0.6), 1.15) : 1,
    // 옷 정보가 하나도 없으면 전신 회색이다 (spec Edge Cases)
    body: top || bottom || shoes ? MANNEQUIN : UNKNOWN,
    // 파츠가 없는 종류는 색이 있어도 미상 회색으로 그린다 (006 FR-006)
    top: {
      // 원피스는 그 단어가 나온 칸의 색이다
      color: outfit.topGray ? UNKNOWN : colorOf(outfit.dressColorFrom === 'bottom' ? bottom : top),
      // 아래 두 값은 모형을 받지 못했을 때의 도형 인형용이다
      shortSleeve: ['tee', 'sleeveless', 'vest', 'dress'].includes(outfit.top),
      outer: ['jacket', 'jumper', 'puffer', 'longpuffer', 'coat'].includes(outfit.top),
    },
    bottom: {
      color: outfit.bottomGray ? UNKNOWN : colorOf(outfit.dressColorFrom === 'top' ? top : bottom),
      shorts: outfit.bottom === 'shorts',
      skirt: ['skirt', 'legs'].includes(outfit.bottom),
    },
    shoes: outfit.shoesGray ? UNKNOWN : colorOf(shoes),
    // 특징에는 색 키가 없어 모자·가방·안경·마스크·보조기구 색은 미상이다 (006 FR-029)
    hat: outfit.hat ? UNKNOWN : null,
    bag: outfit.bag ? UNKNOWN : null,
    eyes: outfit.eyes ? UNKNOWN : null,
    mask: outfit.mask ? UNKNOWN : null,
    aid: outfit.aid ? UNKNOWN : null,
    // 착의와 상관없이 마네킹으로 그린다. 도형 인형은 모형을 받지 못했을 때만 쓴다 (006 FR-001, FR-007)
    mode: 'mannequin',
  }
  return spec
}
