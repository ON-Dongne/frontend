export const GENDER = { M: '남', F: '여' }

// 가린 이름·성별·나이는 선택 입력이라 비어 있을 수 있다 (001 FR-002). 없는 항목은 빼고, 이름이 없으면 "이름 미상"
export function personLabel(p) {
  const name = nameText(p)
  const detail = [GENDER[p?.gender], p?.age != null && `${p.age}세`].filter(Boolean)
  return detail.length ? `${name} (${detail.join(', ')})` : name
}

// 상세의 기본 정보. 없는 항목은 "미상"으로 보여 준다 (001 FR-002, FR-015)
const UNKNOWN_TEXT = '미상'
export const nameText = (p) => p?.nameMasked || '이름 미상'
export const genderText = (p) => GENDER[p?.gender] ?? `성별 ${UNKNOWN_TEXT}`
export const ageText = (p) => (p?.age != null ? `${p.age}세` : `나이 ${UNKNOWN_TEXT}`)

// 12월 21일 오후 1:30. 기기 시간대와 상관없이 한국 시각으로 보여 준다
export function missingAtText(p) {
  if (!p?.missingAt) return UNKNOWN_TEXT
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Seoul',
  }).format(new Date(p.missingAt))
}

// 경보에서 읽은 옷차림. 상세 응답(appearance)과 목록 응답(appearanceTags)을 모두 받는다
export function outfitTexts(alert) {
  const a = alert?.appearance
  const items = [a?.top?.text, a?.bottom?.text, a?.shoes?.text].filter(Boolean)
  return items.length ? items : (alert?.appearanceTags ?? [])
}

// 키, 체형, 그 밖의 특징. 체형은 원문 표현을 그대로 쓴다
export function bodyTexts(alert) {
  const a = alert?.appearance
  const body = a?.bodyType?.text
  return [
    a?.heightCm && `${a.heightCm}cm`,
    body && (body.includes('체형') ? body : `${body} 체형`),
    a?.features,
  ].filter(Boolean)
}

// 112에 말로 전할 인상착의. 78세 남성, 검정 반소매, 남색 반바지
export function spokenDescription(alert) {
  const p = alert?.missingPerson
  const who = [p?.age != null && `${p.age}세`, { M: '남성', F: '여성' }[p?.gender]]
    .filter(Boolean)
    .join(' ')
  return [who, ...outfitTexts(alert)].filter(Boolean).join(', ')
}

export function timeAgo(iso) {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 1) return '방금'
  if (min < 60) return `${min}분 전`
  const hour = Math.floor(min / 60)
  if (hour < 24) return `${hour}시간 전`
  const day = Math.floor(hour / 24)
  return day === 1 ? '어제' : `${day}일 전`
}

// 경보까지의 거리. 서버는 소수 첫째 자리 km로 준다
export function distanceText(km) {
  if (km < 0.1) return '100m 이내'
  return km < 1 ? `${Math.round(km * 1000)}m` : `${km}km`
}

// 수색 거리. 162m, 1.24km
export function metersText(meters = 0) {
  const m = Math.max(0, Number(meters))
  return m >= 1000 ? `${(m / 1000).toFixed(2)}km` : `${m}m`
}

// 수색 시간. 45초, 3분 14초, 1시간 5분
export function durationText(seconds = 0) {
  const sec = Math.max(0, Number(seconds))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  if (h > 0) return `${h}시간 ${m}분`
  return m > 0 ? `${m}분 ${sec % 60}초` : `${sec}초`
}

// 오후 3:42
export const clockTime = (date) =>
  new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' }).format(new Date(date))

// 12월 10일
export const monthDay = (date) =>
  new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(new Date(date))
