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

const colorOf = (garment) => COLORS[garment?.colorKey] ?? UNKNOWN
const has = (text, words) => !!text && words.some((w) => text.includes(w))

export function figureSpec(a) {
  const { top, bottom, shoes, bodyType, heightCm, features } = a ?? {}
  return {
    width: WIDTHS[bodyType?.level] ?? 1,
    height: heightCm ? Math.min(Math.max(heightCm / 170, 0.6), 1.15) : 1,
    // 옷 정보가 하나도 없으면 전신 회색이다 (spec Edge Cases)
    body: top || bottom || shoes ? MANNEQUIN : UNKNOWN,
    top: {
      color: colorOf(top),
      shortSleeve: has(top?.text, ['반팔', '민소매', '나시', '반소매']),
      outer: has(top?.text, ['점퍼', '패딩', '코트', '외투', '잠바', '자켓', '재킷']),
    },
    bottom: {
      color: colorOf(bottom),
      shorts: has(bottom?.text, ['반바지']),
      skirt: has(bottom?.text, ['치마', '스커트']),
    },
    shoes: colorOf(shoes),
    // 특징에는 색 키가 없어 모자 색은 미상이다. 안경은 빈 얼굴에서 눈처럼 보여 칩으로만 보여 준다
    hat: has(features, ['모자']) ? UNKNOWN : null,
  }
}
