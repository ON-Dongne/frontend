import test from 'node:test'
import assert from 'node:assert/strict'
import { pushState } from './pushState.js'

const phone = {
  config: { enabled: true },
  supported: true,
  ios: false,
  standalone: false,
  permission: 'default',
  saved: null,
}
const on = { permission: 'granted', saved: { regionName: '서울 강남구 역삼동' } }
const state = (change) => pushState({ ...phone, ...change })

test('켜기 전과 켠 뒤', () => {
  assert.equal(state({}), 'OFF')
  assert.equal(state({ permission: 'granted' }), 'OFF')
  assert.equal(state(on), 'ON')
})

test('휴대폰에서 막거나 권한을 되돌리면 켜짐으로 보이지 않는다', () => {
  assert.equal(state({ ...on, permission: 'denied' }), 'BLOCKED')
  assert.equal(state({ ...on, permission: 'default' }), 'OFF')
})

test('받을 수 없는 브라우저는 권한보다 먼저 본다', () => {
  assert.equal(state({ supported: false, permission: 'denied' }), 'UNSUPPORTED')
})

test('아이폰은 홈 화면에 추가하기 전에만 추가를 안내한다', () => {
  assert.equal(state({ ios: true, supported: false }), 'NEEDS_INSTALL')
  assert.equal(state({ ios: true, standalone: true, supported: false }), 'UNSUPPORTED')
  assert.equal(state({ ios: true, standalone: true, ...on }), 'ON')
})

test('서버 설정이 꺼져 있거나 못 받았으면 모두 숨긴다', () => {
  for (const config of [null, { enabled: false }]) {
    assert.equal(state({ config, ...on }), 'HIDDEN')
    assert.equal(state({ config, ios: true }), 'HIDDEN')
  }
})
