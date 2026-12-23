import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const code = readFileSync(new URL('../../public/push-sw.js', import.meta.url), 'utf8')
const NOON = Date.parse('2026-12-24T12:00:00+09:00')

const ALERT = {
  v: 1,
  kind: 'ALERT',
  alertId: 7,
  clear: [7],
  silent: false,
  title: '우리 동네에서 실종된 분을 찾고 있어요',
  body: '78세 남성 · 검정 반소매',
  plain: { title: '우리 동네에 실종경보가 떴어요', body: '눌러서 자세히 볼 수 있어요.' },
  released: { title: '경보가 해제됐어요', body: '함께 살펴봐 주셔서 고마워요.' },
}
const HIDDEN = {
  ...ALERT,
  kind: 'HIDDEN',
  silent: true,
  title: '경보 상태가 바뀌었어요',
  body: '확인',
}
const RELEASED = { ...ALERT, kind: 'RELEASED', ...ALERT.released }

const ok = (joinable) => async () => ({ status: 200, ok: true, json: async () => ({ joinable }) })
const status = (code) => async () => ({ status: code, ok: false, json: async () => ({}) })

// tag가 같으면 자리가 바뀌는 휴대폰이다. tag: false면 바뀌지 않는다
function phone({ fetch = ok(true), now = NOON, windows = [], tag = true } = {}) {
  const env = { shown: [], calls: [], opened: [], posted: [], sounds: 0, later: [] }
  const listeners = {}
  class FakeDate extends Date {
    static now = () => now
  }
  const self = {
    addEventListener: (type, fn) => (listeners[type] = fn),
    registration: {
      getNotifications: async () => [...env.shown],
      async showNotification(title, options) {
        if (tag) env.shown = env.shown.filter((n) => n.tag !== options.tag)
        const n = { title, ...options }
        n.close = () => (env.shown = env.shown.filter((x) => x !== n))
        env.shown.push(n)
        if (!options.silent) env.sounds++
      },
    },
    clients: {
      matchAll: async () =>
        windows.map((w) => ({
          ...w,
          postMessage: (m) => env.posted.push({ ...m }),
          focus: async () => env.posted.push('focus'),
        })),
      openWindow: async (url) => env.opened.push(url),
    },
  }
  vm.runInNewContext(code, {
    self,
    AbortSignal,
    Date: FakeDate,
    setTimeout: (fn) => env.later.push(fn),
    fetch: (url, options) => {
      env.calls.push(url)
      return fetch(url, options)
    },
  })
  const fire = async (type, event) => {
    const waits = []
    listeners[type]({ ...event, waitUntil: (p) => waits.push(p) })
    await Promise.all(waits)
  }
  env.push = (msg) => fire('push', { data: { json: () => msg } })
  env.wait = () => Promise.all(env.later.splice(0).map((fn) => fn()))
  env.click = (notification) => fire('notificationclick', { notification })
  return env
}
const titles = (env) => env.shown.map((n) => n.title)

test('찾는 중이면 받은 글을 그대로 띄운다', async () => {
  const env = phone()
  await env.push(ALERT)
  assert.deepEqual(env.calls, ['/api/alerts/7'])
  const [n] = env.shown
  assert.equal(n.title, ALERT.title)
  assert.equal(n.body, ALERT.body)
  assert.equal(n.tag, 'alert-7')
  assert.equal(n.silent, false)
  assert.equal(n.renotify, false)
  assert.deepEqual({ ...n.data }, { app: 'ondongne', kind: 'ALERT', alertId: 7 })
})

test('숨겼거나 확인하지 못하면 실종자 정보를 보이지 않는다', async () => {
  const offline = async () => {
    throw new TypeError('offline')
  }
  for (const fetch of [ok(false), ok(undefined), status(500), offline]) {
    const env = phone({ fetch })
    await env.push(ALERT)
    assert.deepEqual(titles(env), [ALERT.plain.title])
  }
})

test('3초 안에 답이 없으면 기다리지 않는다', async () => {
  const never = (url, { signal }) =>
    new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  const env = phone({ fetch: never })
  const keepAlive = setInterval(() => {}, 1000)
  const start = Date.now()
  await env.push(ALERT)
  clearInterval(keepAlive)
  assert.ok(Date.now() - start < 4000)
  assert.deepEqual(titles(env), [ALERT.plain.title])
})

test('이미 해제된 경보가 늦게 오면 해제 글을 소리 없이 띄운다', async () => {
  const env = phone({ fetch: status(404) })
  await env.push(ALERT)
  assert.deepEqual(titles(env), [ALERT.released.title])
  assert.equal(env.shown[0].body, ALERT.released.body)
  assert.equal(env.sounds, 0)
})

test('해제 알림 뒤에 처음 알림이 늦게 와도 정보가 다시 뜨지 않는다', async () => {
  const env = phone({ fetch: status(404) })
  await env.push(RELEASED)
  await env.push(ALERT)
  assert.deepEqual(titles(env), [RELEASED.title])
  assert.equal(env.sounds, 1)
})

test('밤 9시부터 아침 7시까지는 소리 없이 띄운다', async () => {
  for (const [time, silent] of [
    ['20:59', false],
    ['21:00', true],
    ['00:30', true],
    ['06:59', true],
    ['07:00', false],
  ]) {
    const env = phone({ now: Date.parse(`2026-12-24T${time}:00+09:00`) })
    await env.push(ALERT)
    await env.push(RELEASED)
    assert.equal(env.shown[0].silent, silent, time)
    assert.equal(env.shown[0].renotify, !silent, time)
  }
  const env = phone()
  await env.push({ ...ALERT, silent: true })
  assert.equal(env.shown[0].silent, true)
})

test('해제되면 같은 사람의 경보 알림을 모두 닫고 한 번 알린다', async () => {
  for (const tag of [true, false]) {
    const env = phone({ tag })
    await env.push(ALERT)
    await env.push({ ...ALERT, alertId: 8, clear: [8] })
    await env.push({ ...ALERT, alertId: 9, clear: [9] })
    await env.push({ ...RELEASED, clear: [7, 8] })
    assert.deepEqual(
      env.shown.map((n) => [n.data.alertId, n.data.kind]),
      [
        [9, 'ALERT'],
        [7, 'RELEASED'],
      ],
    )
  }
})

test('숨긴 뒤의 글은 떠 있는 처음 알림의 자리만 소리 없이 바꾼다', async () => {
  for (const tag of [true, false]) {
    const env = phone({ tag })
    await env.push(ALERT)
    await env.push(HIDDEN)
    assert.deepEqual(titles(env), [HIDDEN.title])
    assert.equal(env.sounds, 1)
    await env.push(RELEASED)
    await env.push(HIDDEN)
    assert.deepEqual(titles(env), [RELEASED.title])
  }
})

// 처리가 끝났을 때 떠 있는 알림이 없으면 크롬이 영어로 된 기본 알림을 대신 띄운다
test('이미 지운 알림을 숨기면 소리 없이 띄웠다가 닫는다', async () => {
  const env = phone()
  await env.push({ ...HIDDEN, silent: false })
  assert.deepEqual(titles(env), [HIDDEN.title])
  assert.equal(env.sounds, 0)
  await env.wait()
  assert.deepEqual(env.shown, [])
})

test('숨긴 뒤의 글을 닫기 전에 해제되면 해제 알림은 남긴다', async () => {
  const env = phone()
  await env.push(HIDDEN)
  await env.push(RELEASED)
  await env.wait()
  assert.deepEqual(titles(env), [RELEASED.title])
})

test('다른 경보의 알림이 떠 있으면 숨긴 뒤의 글을 띄우지 않는다', async () => {
  const env = phone()
  await env.push({ ...ALERT, alertId: 8, clear: [8] })
  await env.push(HIDDEN)
  assert.deepEqual(titles(env), [ALERT.title])
  assert.equal(env.later.length, 0)
})

test('같은 경보가 두 번 와도 알림은 하나다', async () => {
  for (const tag of [true, false]) {
    const env = phone({ tag })
    await env.push(ALERT)
    await env.push(ALERT)
    assert.deepEqual(titles(env), [ALERT.title])
  }
})

test('모르는 형식이나 종류가 오면 받은 제목과 내용만 보인다', async () => {
  for (const strange of [
    { v: 2, kind: 'ALERT', alertId: 7, title: '제목', body: '내용' },
    { v: 2, kind: 'HIDDEN', alertId: 7, title: '제목', body: '내용' },
    { v: 1, kind: 'NEWS', alertId: 7, title: '제목', body: '내용' },
  ]) {
    const env = phone()
    await env.push(strange)
    assert.deepEqual(
      env.shown.map((n) => [n.title, n.body]),
      [['제목', '내용']],
    )
    assert.deepEqual(env.calls, [])
  }
})

test('누르면 열린 창에 알리고, 없으면 새로 연다', async () => {
  const closed = phone()
  await closed.push(ALERT)
  await closed.click(closed.shown[0])
  assert.deepEqual(closed.shown, [])
  assert.deepEqual(closed.opened, ['/alerts/7?from=push'])

  const open = phone({ windows: [{ focused: false, visibilityState: 'hidden' }] })
  await open.push(ALERT)
  await open.click(open.shown[0])
  assert.deepEqual(open.opened, [])
  assert.deepEqual(open.posted, [{ type: 'OPEN_ALERT', alertId: 7 }, 'focus'])
})

test('다른 알림과 내용 없는 알림은 건드리지 않는다', async () => {
  const env = phone()
  await env.push(undefined)
  assert.deepEqual(env.shown, [])
  let closed = false
  await env.click({ data: null, close: () => (closed = true) })
  assert.equal(closed, false)
})
