// 길 조각과 길 밖 칸을 지도에 그릴 선으로 바꾼다 (008 contracts/frontend-components.md 3장).
// 위치는 서버 응답처럼 [위도, 경도]다.
import { decodeGeohashBounds } from './geohash.js'

const M_PER_DEG = 111195
const CELL_LAT = 180 / 2 ** 20
const CELL_LNG = 360 / 2 ** 20
const TO_ROAD_M = 35

const lngMeters = (lat) => M_PER_DEG * Math.cos((lat * Math.PI) / 180)

/** 끝이 이어진 조각을 한 줄로 붙인다. 셋 이상이 만나는 갈림길에서는 끊는다 */
export function joinPieces(pieces) {
  const paths = pieces.map((piece) => piece.path).filter((path) => path?.length > 1)
  const ends = new Map()
  const keyOf = (point) => `${point[0]},${point[1]}`
  for (const path of paths) {
    for (const key of [keyOf(path[0]), keyOf(path.at(-1))]) {
      if (!ends.has(key)) ends.set(key, [])
      ends.get(key).push(path)
    }
  }

  const used = new Set()
  const lines = []
  const follow = (first, reversed = false) => {
    used.add(first)
    const line = reversed ? first.toReversed() : [...first]
    for (;;) {
      const meeting = ends.get(keyOf(line.at(-1)))
      const next = meeting.length === 2 && meeting.find((path) => !used.has(path))
      if (!next) break
      used.add(next)
      const forward = keyOf(next[0]) === keyOf(line.at(-1))
      line.push(...(forward ? next : next.toReversed()).slice(1))
    }
    lines.push(line)
  }
  // 줄의 끝에서 시작하고, 그러고도 남은 것은 한 바퀴 도는 길이다
  const isEnd = (point) => ends.get(keyOf(point)).length !== 2
  for (const path of paths) {
    if (used.has(path)) continue
    if (isEnd(path[0])) follow(path)
    else if (isEnd(path.at(-1))) follow(path, true)
  }
  for (const path of paths) if (!used.has(path)) follow(path)
  return lines
}

/** 안 간 길을 진하게 그릴 가까운 골목과 연하게 그릴 나머지로 나눈다. center가 없으면 모두 far */
export function splitTodo(pieces, doneIds, center, nearM) {
  const near = []
  const far = []
  for (const piece of pieces) {
    if (doneIds.has(piece.id)) continue
    const isNear = center && piece.kind === 'ALLEY' && metersFrom(center, middle(piece)) <= nearM
    ;(isNear ? near : far).push(piece)
  }
  return { near, far }
}

const lengthM = (line) =>
  line.reduce((sum, point, i) => {
    if (!i) return 0
    const [from, to] = [line[i - 1], point].map(([lat, lng]) => ({ lat, lng }))
    return sum + metersFrom(from, to)
  }, 0)

/** 안 간 길을 center에서 가까운 줄부터 하나씩 보여 줄 순서. 골목을 먼저 두고 짧은 토막은 뺀다 */
export function todoLinesByDistance(pieces, doneIds, center, minM = 30) {
  const todo = pieces.filter((piece) => !doneIds.has(piece.id))
  const byDistance = (group) =>
    joinPieces(group)
      .filter((line) => lengthM(line) >= minM)
      .map((line) => [
        line,
        Math.min(...line.map(([lat, lng]) => metersFrom(center, { lat, lng }))),
      ])
      .toSorted(([, a], [, b]) => a - b)
      .map(([line]) => line)
  return [
    ...byDistance(todo.filter((piece) => piece.kind === 'ALLEY')),
    ...byDistance(todo.filter((piece) => piece.kind !== 'ALLEY')),
  ]
}

function middle({ path }) {
  const from = path[0]
  const to = path.at(-1)
  return { lat: (from[0] + to[0]) / 2, lng: (from[1] + to[1]) / 2 }
}

export function metersFrom(a, b) {
  return Math.hypot((b.lat - a.lat) * M_PER_DEG, (b.lng - a.lng) * lngMeters(a.lat))
}

/** 길 밖 칸을 단계마다 띠로 이을 선분. 공개된 칸의 자리만 쓰므로 걸은 순서는 알 수 없다 */
export function joinOffRoadCells(cells, lines) {
  const strips = { 1: [], 2: [], 3: [] }
  const placed = new Map()
  for (const { cellHash, level } of cells) {
    const bounds = decodeGeohashBounds(cellHash)
    if (!bounds || !strips[level]) continue
    const x = Math.round((bounds.sw.lng + 180) / CELL_LNG)
    const y = Math.round((bounds.sw.lat + 90) / CELL_LAT)
    const point = [(bounds.sw.lat + bounds.ne.lat) / 2, (bounds.sw.lng + bounds.ne.lng) / 2]
    placed.set(`${x},${y}`, { x, y, level, point, neighbors: 0, shown: false })
  }

  const connect = (from, to, level) => {
    strips[level].push([from.point, to.point ?? to])
    for (const cell of [from, to]) {
      if (cell.level === level) cell.shown = true
    }
  }
  for (const cell of placed.values()) {
    const next = (dx, dy) => placed.get(`${cell.x + dx},${cell.y + dy}`)
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [1, 1],
      [1, -1],
    ]) {
      const other = next(dx, dy)
      if (!other || (dx && dy && (next(dx, 0) || next(0, dy)))) continue
      cell.neighbors += 1
      other.neighbors += 1
      connect(cell, other, Math.min(cell.level, other.level))
    }
  }
  for (const cell of placed.values()) {
    const road = cell.neighbors <= 1 && nearestOnLines(cell.point, lines)
    if (road) connect(cell, road, cell.level)
    if (!cell.shown) strips[cell.level].push([cell.point, cell.point])
  }
  return strips
}

function nearestOnLines([lat, lng], lines) {
  const perLng = lngMeters(lat)
  let nearest = null
  let nearestM = TO_ROAD_M
  for (const { path } of lines) {
    for (let i = 1; i < path.length; i += 1) {
      const x = (path[i - 1][1] - lng) * perLng
      const y = (path[i - 1][0] - lat) * M_PER_DEG
      const dx = (path[i][1] - path[i - 1][1]) * perLng
      const dy = (path[i][0] - path[i - 1][0]) * M_PER_DEG
      const length = dx * dx + dy * dy
      const t = length ? Math.min(1, Math.max(0, -(x * dx + y * dy) / length)) : 0
      const m = Math.hypot(x + t * dx, y + t * dy)
      if (m <= nearestM) {
        nearestM = m
        nearest = [lat + (y + t * dy) / M_PER_DEG, lng + (x + t * dx) / perLng]
      }
    }
  }
  return nearest
}
