import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAppUpdater, isBusyState } from './appUpdate.js'

class FakeWorker extends EventTarget {
  constructor(state) {
    super()
    this.state = state
    this.messages = []
  }
  postMessage(m) {
    this.messages.push(m)
  }
  to(state) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}

function setup({ active = new FakeWorker('activated'), waiting = null } = {}) {
  const registration = Object.assign(new EventTarget(), { active, waiting, installing: null })
  const env = { busy: false, otherBusy: false, reloads: 0, registration }
  env.updater = createAppUpdater({
    registration,
    isBusy: () => env.busy,
    isOtherTabBusy: async () => env.otherBusy,
    reload: () => env.reloads++,
  })
  env.deploy = () => {
    const w = new FakeWorker('installing')
    registration.installing = w
    registration.dispatchEvent(new Event('updatefound'))
    registration.installing = null
    registration.waiting = w
    w.to('installed')
    return w
  }
  env.activate = (w) => {
    registration.waiting = null
    registration.active = w
    w.to('activating')
    w.to('activated')
  }
  return env
}
const settle = () => new Promise((r) => setTimeout(r))

test('한가하면 새 버전을 적용하고 한 번만 새로 고친다', async () => {
  const env = setup()
  const w = env.deploy()
  await settle()
  assert.deepEqual(w.messages, [{ type: 'SKIP_WAITING' }])
  assert.equal(env.reloads, 0)
  env.activate(w)
  await settle()
  await env.updater.tryApply()
  assert.equal(env.reloads, 1)
})

test('수색·작성 중에는 적용도 새로 고침도 미루고 끝나면 적용한다', async () => {
  const env = setup()
  env.busy = true
  const w = env.deploy()
  await settle()
  assert.equal(w.messages.length, 0)
  env.busy = false
  await env.updater.tryApply()
  assert.equal(w.messages.length, 1)
  env.busy = true // 활성화 직전에 다시 바빠진 경우
  env.activate(w)
  await settle()
  assert.equal(env.reloads, 0)
  env.busy = false
  await env.updater.tryApply()
  assert.equal(env.reloads, 1)
})

test('다른 탭이 수색 중이면 새 버전을 적용하지 않는다', async () => {
  const env = setup()
  env.otherBusy = true
  const w = env.deploy()
  await settle()
  assert.equal(w.messages.length, 0)
  env.otherBusy = false
  await env.updater.tryApply()
  assert.equal(w.messages.length, 1)
})

test('앱을 열 때 이미 기다리던 새 버전을 적용한다', async () => {
  const w = new FakeWorker('installed')
  setup({ waiting: w })
  await settle()
  assert.equal(w.messages.length, 1)
})

test('첫 방문 설치에서는 새로 고치지 않는다', async () => {
  const env = setup({ active: null })
  const w = env.deploy()
  env.activate(w)
  await settle()
  await env.updater.tryApply()
  assert.equal(env.reloads, 0)
})

test('수색 세션, 종료 재시도, 로그인 뒤 시작 대기, 작성 화면을 바쁜 상태로 본다', () => {
  const idle = {
    routeName: 'home',
    isSearching: false,
    hasPendingFinish: false,
    hasPendingStart: false,
  }
  assert.equal(isBusyState(idle), false)
  assert.equal(isBusyState({ ...idle, isSearching: true }), true)
  assert.equal(isBusyState({ ...idle, hasPendingFinish: true }), true)
  assert.equal(isBusyState({ ...idle, hasPendingStart: true }), true)
  for (const routeName of ['searching', 'report', 'admin-mock', 'kakao-callback']) {
    assert.equal(isBusyState({ ...idle, routeName }), true, routeName)
  }
})
