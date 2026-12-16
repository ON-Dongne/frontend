// ERD: ZONES. searcherCount = ended_at IS NULL 인 SEARCH_SESSIONS 수
const counts = [
  0, 0, 1, 2, 0, 0, 0, 1, 3, 4, 1, 0, 2, 3, 0, 5, 1, 0, 0, 1, 4, 2, 0, 0, 0, 0, 1, 2, 0, 0, 0, 0, 0,
  0, 0, 0,
]
const ROWS = 'ABCDEF'

export const zones = counts.map((searcherCount, i) => {
  const rowIdx = Math.floor(i / 6)
  const colIdx = i % 6
  return {
    zoneId: i + 1,
    alertId: 1,
    name: `${ROWS[rowIdx]}-${colIdx + 1}`,
    rowIdx,
    colIdx,
    sizeM: 150,
    searcherCount,
  }
})
