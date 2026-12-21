export const GENDER = { M: '남', F: '여' }
export const TARGET_TYPE = { CHILD: '아동', DEMENTIA: '치매 증상 있음', DISABLED: '지적장애' }

// 가린 이름·성별·나이는 선택 입력이라 비어 있을 수 있다 (001 FR-002). 없는 항목은 빼고, 이름이 없으면 "이름 미상"
export function personLabel(p) {
  const name = p?.nameMasked || '이름 미상'
  const detail = [GENDER[p?.gender], p?.age != null && `${p.age}세`].filter(Boolean)
  return detail.length ? `${name} (${detail.join(', ')})` : name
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

// 오후 3:42
export const clockTime = (date) =>
  new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' }).format(new Date(date))

// 12월 10일
export const monthDay = (date) =>
  new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(new Date(date))
