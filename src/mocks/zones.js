// ERD: ZONES. searcherCount = ended_at IS NULL 인 SEARCH_SESSIONS 수
// 격자 중심 = 경보 1의 실종 지점, 한 칸 150m, A행이 북쪽
import { offsetMeters } from '@/utils/kakaoMap'

const ORIGIN = { lat: 37.5006, lng: 127.0364 }
const SIZE_M = 150
const counts = [
  0, 0, 1, 2, 0, 0, 0, 1, 3, 4, 1, 0, 2, 3, 0, 5, 1, 0, 0, 1, 4, 2, 0, 0, 0, 0, 1, 2, 0, 0, 0, 0, 0,
  0, 0, 0,
]
const ROWS = 'ABCDEF'

export const zones = counts.map((searcherCount, i) => {
  const rowIdx = Math.floor(i / 6)
  const colIdx = i % 6
  const center = offsetMeters(ORIGIN, (2.5 - rowIdx) * SIZE_M, (colIdx - 2.5) * SIZE_M)
  return {
    zoneId: i + 1,
    alertId: 1,
    name: `${ROWS[rowIdx]}-${colIdx + 1}`,
    rowIdx,
    colIdx,
    centerLat: center.lat,
    centerLng: center.lng,
    sizeM: SIZE_M,
    searcherCount,
  }
})
