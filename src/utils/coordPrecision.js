// 목격 좌표 정밀도 표시 (003 FR-014·015, data-model.md alerts.coord_precision).
// 시민 카드·상세(US5)와 관제 지도·검증 대기(US4)가 같은 문구와 반경을 쓰도록 한곳에 둔다.

// 대략 위치(REGION)는 시군구 중심 좌표라 핀 대신 이 반경의 점선 원으로 보인다
export const REGION_RADIUS_M = 1500

// 관제 검증 대기처럼 정밀도를 늘 적는 곳의 문구
export const PRECISION_TEXT = {
  EXACT: '주소 좌표',
  REGION: '대략 위치(시군구 중심)',
  NONE: '위치 정보 없음',
}

// 지도 점 옆 이름표. 대략 위치는 시군구 중심이라 목격 지점이라고 부르지 않는다
export function lastSeenCaption(precision) {
  return precision === 'REGION' ? '대략 위치' : '마지막 목격'
}

// 시민 카드·상세 꼬리표. 정확한 좌표(EXACT)는 따로 적지 않는다
export function precisionBadge(precision) {
  if (precision === 'REGION') return '대략 위치'
  if (precision === 'NONE') return '위치 정보 없음'
  return ''
}
