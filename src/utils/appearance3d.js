// APPEARANCES 문장(상의·하의·신발·특징)을 3D 인형 설정으로 바꾼다.
// 색 이름은 앞에서부터 먼저 맞는 것을 쓴다 (청록이 청보다 먼저).
const COLORS = [
  [['청록'], '#1f8a8a'],
  [['남색', '네이비'], '#1f2a4a'],
  [['하늘'], '#7cb8e8'],
  [['파란', '파랑', '블루'], '#2f6fdc'],
  [['청바지', '청'], '#3b5b8c'],
  [['빨간', '빨강', '레드', '붉은'], '#d23a3a'],
  [['주황', '오렌지'], '#f08a24'],
  [['노란', '노랑', '옐로'], '#f2c94c'],
  [['초록', '녹색', '그린'], '#3c9a5f'],
  [['카키'], '#6b6b3a'],
  [['보라', '퍼플'], '#7b4fc9'],
  [['분홍', '핑크'], '#f19ac0'],
  [['갈색', '브라운', '밤색'], '#7a5230'],
  [['베이지'], '#d9c3a0'],
  [['회색', '그레이'], '#8a8d93'],
  [['흰', '하얀', '흰색', '화이트'], '#f2f2f2'],
  [['검정', '검은', '블랙', '까만'], '#24262b'],
]

export const SKIN = '#e0b48f'

export function colorOf(text, fallback) {
  if (!text) return fallback
  for (const [words, hex] of COLORS) if (words.some((w) => text.includes(w))) return hex
  return fallback
}

const has = (text, words) => !!text && words.some((w) => text.includes(w))

export function figureSpec(a) {
  const body = a?.bodyType ?? ''
  const width = has(body, ['마른', '왜소', '날씬', '호리'])
    ? 0.85
    : has(body, ['통통', '뚱뚱', '건장', '비만', '큰 체격', '덩치'])
      ? 1.2
      : 1
  const height = a?.heightCm ? Math.min(Math.max(a.heightCm / 170, 0.6), 1.15) : 1

  return {
    width,
    height,
    top: {
      color: colorOf(a?.top, '#8a8d93'),
      shortSleeve: has(a?.top, ['반팔', '민소매', '나시', '반소매']),
      outer: has(a?.top, ['점퍼', '패딩', '코트', '외투', '잠바', '자켓', '재킷']),
    },
    bottom: {
      color: colorOf(a?.bottom, '#3a3d44'),
      shorts: has(a?.bottom, ['반바지']),
      skirt: has(a?.bottom, ['치마', '스커트']),
    },
    shoes: colorOf(a?.shoes, '#2a2a2a'),
    glasses: has(a?.features, ['안경']),
    hat: has(a?.features, ['모자']) ? colorOf(a?.features, '#24262b') : null,
  }
}
