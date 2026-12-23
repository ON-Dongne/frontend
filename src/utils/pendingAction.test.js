import test from 'node:test'
import assert from 'node:assert/strict'
import { savePendingAction, consumePendingAction, takeStartAfterReload } from './pendingAction.js'

const store = new Map()
globalThis.sessionStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
  removeItem: (key) => store.delete(key),
}
const start = { type: 'START_SEARCH', alertId: 12, to: '/alerts/12', afterReload: true }

test('새로 고친 뒤 하던 수색 시작을 한 번만 잇는다', () => {
  savePendingAction(start)
  assert.equal(takeStartAfterReload('/alerts/12'), 12)
  assert.equal(takeStartAfterReload('/alerts/12'), null)
})

test('다른 화면으로 갔으면 시작하지 않고 지운다', () => {
  savePendingAction(start)
  assert.equal(takeStartAfterReload('/'), null)
  assert.equal(takeStartAfterReload('/alerts/12'), null)
})

test('15분이 지났으면 시작하지 않는다', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 0 })
  savePendingAction(start)
  t.mock.timers.setTime(15 * 60 * 1000 + 1)
  assert.equal(takeStartAfterReload('/alerts/12'), null)
})

test('로그인을 기다리는 동작은 그대로 둔다', () => {
  savePendingAction({ type: 'START_SEARCH', alertId: 12, to: '/alerts/12' })
  assert.equal(takeStartAfterReload('/alerts/12'), null)
  assert.equal(consumePendingAction().alertId, 12)
  assert.equal(consumePendingAction(), null)
})
