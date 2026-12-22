// 연령 구간·키 배율·착장 매핑 규칙 (006 research 15). 새 패키지 없이 `node --test src/utils/appearance3d.test.js`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AGE_GROUPS, ageGroupOf, outfitOf, figureSpec } from './appearance3d.js'

const UNKNOWN = '#9CA3AF'

test('연령 구간 경계', () => {
  const cases = [
    [0, 'INFANT'],
    [6, 'INFANT'],
    [7, 'CHILD'],
    [12, 'CHILD'],
    [13, 'TEEN'],
    [18, 'TEEN'],
    [19, 'ADULT'],
    [64, 'ADULT'],
    [65, 'SENIOR'],
    [120, 'SENIOR'],
  ]
  for (const [age, group] of cases) assert.equal(ageGroupOf(age), group, `나이 ${age}`)
})

test('사람 나이로 볼 수 없으면 미상', () => {
  for (const age of [null, undefined, -1, 3.5, 121, '9', Number.NaN]) {
    assert.equal(ageGroupOf(age), null, `나이 ${String(age)}`)
  }
})

test('0세는 미상이 아니라 유아', () => {
  const s = figureSpec({}, 0)
  assert.equal(s.ageGroup, 'INFANT')
  assert.equal(s.ageUnknown, false)
})

test('나이 없음은 성인 모형과 연령 미상', () => {
  const s = figureSpec({ heightCm: 120 }, null)
  assert.equal(s.ageGroup, 'ADULT')
  assert.equal(s.ageUnknown, true)
})

test('키 배율은 고른 연령의 기준 키로 한 번만', () => {
  assert.equal(figureSpec({}, 30).modelScale, 1)
  assert.equal(figureSpec({ heightCm: 130 }, 9).modelScale, 130 / 134)
  assert.equal(figureSpec({ heightCm: 158 }, 78).modelScale, 1)
  assert.equal(figureSpec({ heightCm: 170 }, 78).modelScale, 170 / 158)
  assert.equal(figureSpec({ heightCm: 300 }, 30).modelScale, 210 / 170)
  assert.equal(figureSpec({ heightCm: 10 }, 3).modelScale, 40 / 102)
  assert.deepEqual(Object.fromEntries(Object.entries(AGE_GROUPS).map(([k, g]) => [k, g.baseCm])), {
    INFANT: 102,
    CHILD: 134,
    TEEN: 160,
    ADULT: 170,
    SENIOR: 158,
  })
})

const top = (text) => outfitOf({ top: { text } })
const bottom = (text) => outfitOf({ bottom: { text } })
const shoes = (text) => outfitOf({ shoes: { text } })
const features = (text) => outfitOf({ features: text })

test('상의 매핑 (spec FR-026)', () => {
  const cases = [
    ['빨간 반팔 티셔츠', 'tee'],
    ['검정 반소매', 'tee'],
    ['흰색 반팔티셔츠', 'tee'],
    ['흰색 긴팔', 'long'],
    ['검정 긴팔티셔츠', 'long'],
    ['검정 티셔츠', 'long'],
    ['맨투맨', 'long'],
    ['남색 트레이닝복', 'long'],
    ['빨간 민소매', 'sleeveless'],
    ['나시', 'sleeveless'],
    ['파란 셔츠', 'shirt'],
    ['체크 남방', 'shirt'],
    ['회색 니트', 'sweater'],
    ['스웨터', 'sweater'],
    ['검정 후드티', 'hoodie'],
    ['후드티셔츠', 'hoodie'],
    ['회색 후드집업', 'ziphood'],
    ['남색 재킷', 'jacket'],
    ['자켓', 'jacket'],
    ['외투', 'jacket'],
    ['검정 점퍼', 'jumper'],
    ['잠바', 'jumper'],
    ['바람막이', 'jumper'],
    ['검정 패딩', 'puffer'],
    ['패딩점퍼', 'puffer'],
    ['검정 롱패딩', 'longpuffer'],
    ['베이지 코트', 'coat'],
    ['회색 가디건', 'cardigan'],
    ['카디건', 'cardigan'],
    ['조끼', 'vest'],
    ['교복', 'uniform'],
    ['꽃무늬 원피스', 'dress'],
  ]
  for (const [text, key] of cases) {
    const o = top(text)
    assert.equal(o.top, key, text)
    assert.equal(o.topGray, false, text)
  }
})

test('한 칸에 여럿이면 밖에 보이는 옷 (FR-027)', () => {
  assert.equal(top('검정 패딩 점퍼').top, 'puffer')
  assert.equal(top('패딩 조끼').top, 'puffer')
  assert.equal(top('가디건과 셔츠').top, 'cardigan')
  assert.equal(top('반팔 위에 후드집업').top, 'ziphood')
  assert.equal(top('코트 안에 긴팔').top, 'coat')
  assert.equal(top('롱패딩 안에 니트').top, 'longpuffer')
  assert.equal(top('셔츠에 조끼').top, 'vest')
  assert.equal(top('교복 위 점퍼').top, 'jumper')
  assert.equal(bottom('반바지 레깅스').bottom, 'shorts')
  assert.equal(bottom('청바지 치마').bottom, 'skirt')
  assert.equal(shoes('운동화 부츠').shoes, 'boots')
  assert.equal(shoes('구두 샌들').shoes, 'dress_shoes')
})

test('하의 매핑', () => {
  const cases = [
    ['검정 바지', 'pants', false],
    ['긴바지', 'pants', false],
    ['남색 청바지', 'jeans', false],
    ['데님바지', 'jeans', false],
    ['슬랙스', 'slacks', false],
    ['면바지', 'slacks', false],
    ['트레이닝바지', 'training', false],
    ['츄리닝', 'training', false],
    ['레깅스', 'leggings', false],
    ['남색 반바지', 'shorts', false],
    ['검정 치마', 'skirt', false],
    ['스커트', 'skirt', false],
    ['교복', 'pants', true],
  ]
  for (const [text, key, gray] of cases) {
    const o = bottom(text)
    assert.equal(o.bottom, key, text)
    assert.equal(o.bottomGray, gray, text)
  }
})

test('신발 매핑', () => {
  const cases = [
    ['흰색 운동화', 'sneakers', false],
    ['스니커즈', 'sneakers', false],
    ['슬리퍼', 'slides', false],
    ['실내화', 'slides', false],
    ['검정 구두', 'dress_shoes', false],
    ['하이힐', 'dress_shoes', false],
    ['로퍼', 'dress_shoes', false],
    ['샌들', 'sandals', false],
    ['부츠', 'boots', false],
    ['장화', 'boots', false],
    ['크록스', 'crocs', false],
    ['흰 고무신', 'sneakers', true],
  ]
  for (const [text, key, gray] of cases) {
    const o = shoes(text)
    assert.equal(o.shoes, key, text)
    assert.equal(o.shoesGray, gray, text)
  }
})

test('원피스는 상의 자리에 입고 하의 대신 다리', () => {
  const a = outfitOf({ top: { text: '꽃무늬 원피스' }, bottom: { text: '검정 레깅스' } })
  assert.equal(a.top, 'dress')
  assert.equal(a.bottom, 'legs')
  assert.equal(a.dressColorFrom, 'top')
  const b = outfitOf({ top: { text: '흰 셔츠' }, bottom: { text: '검정 원피스' } })
  assert.equal(b.top, 'dress')
  assert.equal(b.bottom, 'legs')
  assert.equal(b.dressColorFrom, 'bottom')
  const c = outfitOf({ top: { text: '베이지 코트' }, bottom: { text: '검정 원피스' } })
  assert.equal(c.top, 'coat')
  assert.equal(c.bottom, 'pants')
  assert.equal(c.bottomGray, true)
  assert.equal(c.dressColorFrom, null)
  const s = figureSpec(
    { top: { text: '흰 셔츠', colorKey: 'white' }, bottom: { text: '빨간 원피스', colorKey: 'red' } },
    30,
  )
  assert.equal(s.top.color, figureSpec({ top: { text: '빨간', colorKey: 'red' } }, 30).top.color)
})

test('종류를 모르면 기본 파츠를 그 색으로', () => {
  const o = outfitOf({})
  assert.deepEqual(o, {
    top: 'long',
    topGray: false,
    bottom: 'pants',
    bottomGray: false,
    shoes: 'sneakers',
    shoesGray: false,
    dressColorFrom: null,
    hat: null,
    bag: null,
    eyes: null,
    mask: null,
    aid: null,
  })
  const s = figureSpec({ top: { text: '빨간색', colorKey: 'red' } }, 30)
  assert.equal(s.outfit.top, 'long')
  assert.notEqual(s.top.color, UNKNOWN)
})

test('특징의 모자·가방·눈·마스크·보조기구', () => {
  assert.equal(features('검정 야구모자').hat, 'cap')
  assert.equal(features('모자').hat, 'cap')
  assert.equal(features('캡모자').hat, 'cap')
  assert.equal(features('털모자').hat, 'beanie')
  assert.equal(features('비니').hat, 'beanie')
  assert.equal(features('벙거지').hat, 'bucket')
  assert.equal(features('모자, 비니').hat, 'beanie')
  assert.equal(features('흰머리').hat, null)
  assert.equal(features('백팩').bag, 'backpack')
  assert.equal(features('배낭').bag, 'backpack')
  assert.equal(features('가방, 안경').bag, 'backpack')
  assert.equal(features('크로스백').bag, 'crossbody')
  assert.equal(features('손가방').bag, 'handbag')
  assert.equal(features('핸드백').bag, 'handbag')
  assert.equal(features('안경').eyes, 'glasses')
  assert.equal(features('선글라스').eyes, 'sunglasses')
  assert.equal(features('안경, 선글라스').eyes, 'sunglasses')
  assert.equal(features('마스크').mask, 'mask')
  assert.equal(features('지팡이').aid, 'cane')
  assert.equal(features('보행기').aid, 'walker')
  assert.equal(features('보행보조기').aid, 'walker')
  assert.equal(features('지팡이, 보행기').aid, 'walker')
  const both = features('손가방, 보행기')
  assert.equal(both.aid, 'walker')
  assert.equal(both.bag, null)
  assert.equal(features('백팩, 보행기').bag, 'backpack')
})

test('파츠 없음 부위는 색이 있어도 회색, 소품은 늘 회색', () => {
  const s = figureSpec(
    {
      top: { text: '빨간 민소매', colorKey: 'red' },
      bottom: { text: '남색 교복', colorKey: 'navy' },
      shoes: { text: '검정 고무신', colorKey: 'black' },
      features: '안경, 마스크, 지팡이, 모자, 백팩',
    },
    30,
  )
  assert.notEqual(s.top.color, UNKNOWN)
  assert.equal(s.bottom.color, UNKNOWN)
  assert.equal(s.shoes, UNKNOWN)
  for (const k of ['hat', 'bag', 'eyes', 'mask', 'aid']) assert.equal(s[k], UNKNOWN, k)
})

test('체형 단계와 표시 방식', () => {
  assert.equal(figureSpec({ bodyType: { level: 'THIN' } }, 30).level, 'THIN')
  assert.equal(figureSpec({ bodyType: { level: 'HEAVY' } }, 30).level, 'HEAVY')
  assert.equal(figureSpec({ bodyType: { text: '건장한', level: null } }, 30).level, 'AVERAGE')
  assert.equal(figureSpec({ top: { text: '반팔' } }, 30).mode, 'mannequin')
})
