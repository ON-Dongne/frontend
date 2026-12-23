import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_SCALE, RESET, moveBy, zoomAt } from './pinchZoom.js'

const BOX = { width: 300, height: 400 }

test('손가락 사이에 있던 부분은 키운 뒤에도 그 자리에 있다', () => {
  const at = { x: 50, y: -80 }
  const next = zoomAt(RESET, 2, at, BOX)
  // 키우기 전 at에 있던 사진 속 점은 (at - 밀린 거리) / 배율로 구한다
  assert.deepEqual({ x: (at.x - next.x) / next.scale, y: (at.y - next.y) / next.scale }, at)
})

test('정해진 배율 밖으로는 커지거나 작아지지 않는다', () => {
  assert.equal(zoomAt(RESET, 99, { x: 0, y: 0 }, BOX).scale, MAX_SCALE)
  assert.deepEqual(zoomAt({ scale: 2, x: 100, y: 100 }, 0.2, { x: 0, y: 0 }, BOX), { ...RESET })
})

test('옮겨도 사진 가장자리가 자리 안쪽으로 들어오지 않는다', () => {
  assert.deepEqual(moveBy({ scale: 2, x: 0, y: 0 }, 999, -999, BOX), { scale: 2, x: 150, y: -200 })
  assert.deepEqual(moveBy(RESET, 40, 40, BOX), { ...RESET })
})
