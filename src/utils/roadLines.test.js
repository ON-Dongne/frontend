import test from 'node:test'
import assert from 'node:assert/strict'
import { joinPieces, splitTodo, joinOffRoadCells, todoLinesByDistance } from './roadLines.js'

const M = 1 / 111195 // 1m의 위도
const LAT = 37.5006
const LNG = 127.0364
const LNG_M = M / Math.cos((LAT * Math.PI) / 180)
const at = (east, north) => [LAT + north * M, LNG + east * LNG_M]
const piece = (id, from, to, kind = 'ALLEY') => ({ id, kind, path: [at(...from), at(...to)] })

test('끝이 이어진 조각은 방향이 달라도 한 줄이 된다', () => {
  const [line, ...rest] = joinPieces([
    piece('a', [0, 0], [20, 0]),
    piece('c', [60, 0], [40, 0]),
    piece('b', [20, 0], [40, 0]),
  ])
  assert.equal(rest.length, 0)
  const xs = line.map((p) => Math.round((p[1] - LNG) / LNG_M))
  assert.deepEqual(xs[0] === 0 ? xs : xs.toReversed(), [0, 20, 40, 60])
})

test('갈림길에서는 끊고, 한 바퀴 도는 길도 빠뜨리지 않는다', () => {
  const fork = joinPieces([
    piece('a', [0, 0], [20, 0]),
    piece('b', [20, 0], [40, 0]),
    piece('c', [20, 0], [20, 20]),
  ])
  assert.equal(fork.length, 3)
  const loop = joinPieces([
    piece('a', [0, 0], [20, 0]),
    piece('b', [20, 0], [20, 20]),
    piece('c', [20, 20], [0, 0]),
  ])
  assert.equal(loop.length, 1)
  assert.equal(loop[0].length, 4)
  assert.deepEqual(joinPieces([]), [])
})

test('가까운 골목만 진하게, 큰길과 진입로와 먼 길은 연하게 나눈다', () => {
  const pieces = [
    piece('near', [180, 0], [200, 0]),
    piece('far', [200, 0], [220, 0]),
    piece('road', [0, 0], [20, 0], 'OTHER'),
    piece('done', [0, 0], [0, 20]),
  ]
  const center = { lat: LAT, lng: LNG }
  const { near, far } = splitTodo(pieces, new Set(['done']), center, 200)
  assert.deepEqual(
    near.map((p) => p.id),
    ['near'],
  )
  assert.deepEqual(
    far.map((p) => p.id),
    ['far', 'road'],
  )
})

test('기준 위치가 없으면 안 간 길을 모두 연하게 둔다', () => {
  const { near, far } = splitTodo([piece('a', [0, 0], [20, 0])], new Set(), null, 200)
  assert.equal(near.length, 0)
  assert.equal(far.length, 1)
})

// 여덟 글자 칸은 위아래 약 19m, 양옆 약 30m다. fcs 위가 fct, fct 오른쪽이 fcv
const cell = (tail, level = 1) => ({ cellHash: `wydm6${tail}`, level })
const count = (strips) => [1, 2, 3].map((level) => strips[level].length)
const isDot = ([from, to]) => from[0] === to[0] && from[1] === to[1]

test('위아래와 양옆으로 붙은 칸의 가운데를 잇는다', () => {
  const strips = joinOffRoadCells([cell('fcs'), cell('fct'), cell('fcv')], [])
  assert.deepEqual(count(strips), [2, 0, 0])
  assert.ok(!strips[1].some(isDot))
})

test('대각선은 사이에 놓인 칸이 없을 때만 잇는다', () => {
  assert.equal(joinOffRoadCells([cell('fcs'), cell('fcv')], [])[1].length, 1)
  // fct가 사이에 있으면 fcs와 fcv를 바로 잇지 않는다
  assert.equal(joinOffRoadCells([cell('fcs'), cell('fcv'), cell('fct')], [])[1].length, 2)
})

test('혼자 떨어진 칸은 점으로 남고, 모르는 칸은 건너뛴다', () => {
  const strips = joinOffRoadCells([cell('fcs', 2), { cellHash: '??', level: 1 }], [])
  assert.deepEqual(count(strips), [0, 1, 0])
  assert.ok(isDot(strips[2][0]))
})

test('단계가 다른 이웃은 낮은 단계로 잇고, 높은 칸은 제 색 점으로 남는다', () => {
  const strips = joinOffRoadCells([cell('fcs', 1), cell('fct', 3)], [])
  assert.deepEqual(count(strips), [1, 0, 1])
  assert.ok(!isDot(strips[1][0]))
  assert.ok(isDot(strips[3][0]))
})

test('끝 칸은 35m 안의 가장 가까운 간 길에 잇고, 더 멀면 잇지 않는다', () => {
  const [[center]] = joinOffRoadCells([cell('fcs', 2)], [])[2]
  const roadAt = (m) => ({
    path: [
      [center[0] - 50 * M, center[1] - m * LNG_M],
      [center[0] + 50 * M, center[1] - m * LNG_M],
    ],
  })
  const strip = joinOffRoadCells([cell('fcs', 2)], [roadAt(60), roadAt(30)])[2]
  assert.equal(strip.length, 1)
  assert.ok(Math.abs(strip[0][1][1] - (center[1] - 30 * LNG_M)) < 0.5 * LNG_M)
  assert.ok(isDot(joinOffRoadCells([cell('fcs', 2)], [roadAt(36)])[2][0]))
})

test('안 간 길은 가까운 골목부터 보이고, 간 길과 짧은 토막은 빼고, 큰길은 뒤로 보낸다', () => {
  const center = { lat: 37.5, lng: 127.03 }
  // 위도 0.001도는 약 111m
  const piece = (id, kind, lat, length = 0.001) => ({
    id,
    kind,
    path: [
      [lat, 127.03],
      [lat, 127.03 + length],
    ],
  })
  const pieces = [
    piece('big', 'MAIN', 37.5001),
    piece('far', 'ALLEY', 37.504),
    piece('done', 'ALLEY', 37.5002),
    piece('short', 'ALLEY', 37.5003, 0.0001),
    piece('near', 'ALLEY', 37.501),
  ]
  const order = todoLinesByDistance(pieces, new Set(['done']), center).map((line) => line[0][0])
  assert.deepEqual(order, [37.501, 37.504, 37.5001])
})
