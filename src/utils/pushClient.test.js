import test from 'node:test'
import assert from 'node:assert/strict'
import { createPushClient } from './pushClient.js'

const YEOKSAM = { code: '1168010100', name: '서울 강남구 역삼동' }
const SAVED = {
  endpoint: 'old',
  regionCode: YEOKSAM.code,
  regionName: YEOKSAM.name,
  radiusKm: 2,
  demoDevice: false,
}

// 휴대폰과 서버를 흉내 낸다. 한 일은 log에 순서대로 남는다
function setup({ saved = null, permission = 'default', sub = null, server = {} } = {}) {
  const log = []
  const store = new Map(saved ? [['ondongne.push', saved]] : [])
  const env = {
    log,
    store,
    answer: 'granted',
    offline: false,
    released: [],
    server,
    shown: [],
    next: 1,
  }
  const makeSub = (endpoint, key) => ({
    endpoint,
    key,
    toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }),
    async unsubscribe() {
      log.push(`unsubscribe ${endpoint}`)
      env.sub = null
    },
  })
  env.sub = sub && makeSub(sub, 'key')
  env.permission = permission
  env.show = (kind, alertId) => {
    const n = { data: { app: 'ondongne', kind, alertId } }
    n.close = () => (env.shown = env.shown.filter((x) => x !== n))
    env.shown.push(n)
  }
  const net = (fn) => async (arg) => {
    if (env.offline) throw Object.assign(new Error('offline'), { status: 0 })
    return fn(arg)
  }
  // 서버가 다음 저장의 답을 늦게 준다. 돌려받은 함수를 부르면 답이 온다
  env.holdSave = () => {
    let answer
    env.held = new Promise((done) => (answer = done))
    return answer
  }
  env.state = { config: { enabled: true, publicKey: 'key' }, permission, saved, justOn: false }
  env.client = createPushClient({
    state: env.state,
    storage: {
      get: (k) => store.get(k) ?? null,
      set: (k, v) => (v == null ? store.delete(k) : store.set(k, v)),
    },
    getAlert: net(async (id) => (env.released.includes(id) ? null : { alertId: id })),
    api: {
      getConfig: async () => env.state.config,
      save: net(async (body) => {
        log.push(`save ${body.endpoint} ${body.regionName} ${body.radiusKm}`)
        const { held } = env
        env.held = null
        await held
        if (env.saveError) throw env.saveError
        server[body.endpoint] = { enabled: true, demoDevice: false, ...body }
        return server[body.endpoint]
      }),
      status: net(async (e) => server[e] ?? { enabled: false }),
      off: net(async (e) => {
        log.push(`off ${e}`)
        delete server[e]
      }),
    },
    device: {
      permission: () => env.permission,
      requestPermission: async () => {
        log.push('ask')
        return (env.permission = env.answer)
      },
      subscription: async () => env.sub,
      subscribe: async (key) => {
        log.push('subscribe')
        if (env.subscribeError) throw env.subscribeError
        return (env.sub = makeSub(`new${env.next++}`, key))
      },
      keyOf: (s) => s.key,
      notifications: async () => [...env.shown],
    },
  })
  return env
}

// 이미 풀려 있는 일이 모두 끝날 때까지 기다린다
const tick = () => new Promise((done) => setTimeout(done))

test('켜면 권한을 먼저 묻고 등록한 뒤 휴대폰에 적는다', async () => {
  const env = setup()
  await env.client.turnOn(YEOKSAM, 2)
  assert.deepEqual(env.log, ['ask', 'subscribe', 'save new1 서울 강남구 역삼동 2'])
  assert.equal(env.state.saved.endpoint, 'new1')
  assert.equal(env.state.justOn, true)
  assert.deepEqual(env.store.get('ondongne.push'), env.state.saved)
})

test('거부하거나 고르지 않으면 아무것도 등록하지 않는다', async () => {
  for (const [answer, code] of [
    ['denied', 'BLOCKED'],
    ['default', 'DISMISSED'],
  ]) {
    const env = setup()
    env.answer = answer
    await assert.rejects(env.client.turnOn(YEOKSAM, 2), { code })
    assert.deepEqual(env.log, ['ask'])
    assert.equal(env.state.saved, null)
  }
})

test('서버 저장이 실패하면 방금 만든 구독을 지우고, 저장됐을 때를 위해 끄기도 보낸다', async () => {
  const env = setup()
  env.saveError = Object.assign(new Error(), { status: 503 })
  await assert.rejects(env.client.turnOn(YEOKSAM, 2), { status: 503 })
  assert.equal(env.sub, null)
  assert.equal(env.state.saved, null)
  await env.client.syncOnOpen()
  assert.equal(env.log.at(-1), 'off new1')
})

test('바꾸기는 같은 주소로 저장하고, 실패해도 켜 둔 것은 그대로다', async () => {
  const env = setup({ saved: SAVED, permission: 'granted', sub: 'old' })
  await env.client.change(YEOKSAM, 5)
  assert.deepEqual(env.log, ['save old 서울 강남구 역삼동 5'])
  assert.equal(env.state.saved.radiusKm, 5)
  env.saveError = Object.assign(new Error(), { status: 429 })
  await assert.rejects(env.client.change(YEOKSAM, 1))
  assert.equal(env.sub.endpoint, 'old')
  assert.equal(env.state.saved.radiusKm, 5)
})

test('끄면 떠 있던 알림을 모두 닫고 구독과 서버 기록을 지운다', async () => {
  const env = setup({ saved: SAVED, permission: 'granted', sub: 'old', server: { old: {} } })
  env.show('ALERT', 1)
  env.show('RELEASED', 2)
  await env.client.turnOff()
  assert.deepEqual(env.log, ['unsubscribe old', 'off old'])
  assert.deepEqual(env.shown, [])
  assert.deepEqual(env.server, {})
  assert.equal(env.store.size, 0)
})

test('통신이 끊긴 채 꺼도 꺼지고, 다음에 앱을 열 때 서버에 알린다', async () => {
  const env = setup({ saved: SAVED, permission: 'granted', sub: 'old', server: { old: {} } })
  env.offline = true
  await env.client.turnOff()
  assert.equal(env.state.saved, null)
  assert.equal(env.sub, null)
  env.offline = false
  await env.client.syncOnOpen()
  assert.deepEqual(env.server, {})
  await env.client.syncOnOpen()
  assert.equal(env.log.filter((l) => l === 'off old').length, 1)
})

test('앱을 열어 다시 등록하는 사이에 끄면, 답이 늦게 와도 꺼진 채로 둔다', async () => {
  for (const sub of ['old', null]) {
    const env = setup({ saved: SAVED, permission: 'granted', sub })
    const answer = env.holdSave()
    const opening = env.client.syncOnOpen()
    await tick()
    await env.client.turnOff()
    answer()
    await opening
    assert.equal(env.state.saved, null)
    assert.equal(env.store.size, 0)
    assert.equal(env.sub, null)
    assert.deepEqual(env.server, {})
  }
})

test('바꾸는 사이에 창을 닫고 꺼도 다시 켜지지 않는다', async () => {
  const env = setup({ saved: SAVED, permission: 'granted', sub: 'old', server: { old: {} } })
  const answer = env.holdSave()
  const changing = env.client.change(YEOKSAM, 5)
  await tick()
  await env.client.turnOff()
  answer()
  await changing
  assert.equal(env.state.saved, null)
  assert.deepEqual(env.server, {})
})

test('다시 등록하는 사이에 바꾸거나, 껐다가 켜면 마지막에 고른 것이 남는다', async () => {
  for (const offFirst of [false, true]) {
    const env = setup({ saved: SAVED, permission: 'granted', sub: 'old' })
    const answer = env.holdSave()
    const opening = env.client.syncOnOpen()
    await tick()
    if (offFirst) await env.client.turnOff()
    const last = offFirst ? env.client.turnOn(YEOKSAM, 5) : env.client.change(YEOKSAM, 5)
    await tick()
    answer()
    await Promise.all([opening, last])
    const { endpoint, radiusKm } = env.state.saved
    assert.equal(radiusKm, 5)
    assert.equal(env.sub.endpoint, endpoint)
    assert.deepEqual(Object.keys(env.server), [endpoint])
    assert.equal(env.server[endpoint].radiusKm, 5)
  }
})

test('앱을 열 때 휴대폰이 막았으면 꺼짐으로 바꾸고 서버에도 알린다', async () => {
  const env = setup({ saved: SAVED, permission: 'denied', server: { old: {} } })
  await env.client.syncOnOpen()
  assert.equal(env.state.saved, null)
  assert.deepEqual(env.server, {})
})

test('앱을 열 때 서버가 모르는 휴대폰은 다시 등록한다', async () => {
  const env = setup({ saved: SAVED, permission: 'granted', sub: 'old' })
  await env.client.syncOnOpen()
  assert.deepEqual(env.log, ['save old 서울 강남구 역삼동 2'])
  assert.equal(env.state.justOn, false)
})

test('서명 키가 바뀌면 구독을 새로 만들고 예전 주소는 지운다', async () => {
  const env = setup({ saved: SAVED, permission: 'granted', sub: 'old', server: { old: {} } })
  env.state.config = { enabled: true, publicKey: 'changed' }
  await env.client.syncOnOpen()
  assert.equal(env.state.saved.endpoint, 'new1')
  assert.deepEqual(Object.keys(env.server), ['new1'])
})

test('다시 등록하지 못하면 꺼짐으로 보인다', async () => {
  const env = setup({ saved: SAVED, permission: 'granted' })
  env.subscribeError = new Error('AbortError')
  await env.client.syncOnOpen()
  assert.equal(env.state.saved, null)
})

test('통신이 끊겨 확인하지 못하면 켜 둔 대로 둔다', async () => {
  const env = setup({ saved: SAVED, permission: 'granted', sub: 'old' })
  env.offline = true
  await env.client.syncOnOpen()
  assert.deepEqual(env.state.saved, SAVED)
})

test('서버에 적힌 시연 휴대폰 표시를 가져온다', async () => {
  const server = { old: { ...SAVED, enabled: true, demoDevice: true } }
  const env = setup({ saved: SAVED, permission: 'granted', sub: 'old', server })
  await env.client.syncOnOpen()
  assert.equal(env.state.saved.demoDevice, true)
})

test('앱을 열 때 해제된 경보의 알림만 닫고, 해제 알림과 확인 못 한 것은 둔다', async () => {
  const env = setup()
  env.show('ALERT', 1)
  env.show('HIDDEN', 2)
  env.show('ALERT', 3)
  env.show('RELEASED', 4)
  env.released = [1, 2, 4]
  await env.client.syncOnOpen()
  assert.deepEqual(
    env.shown.map((n) => n.data.alertId),
    [3, 4],
  )
  env.offline = true
  await env.client.syncOnOpen()
  assert.equal(env.shown.length, 2)
  await env.client.closeAlert(3)
  assert.deepEqual(
    env.shown.map((n) => n.data.alertId),
    [4],
  )
})
