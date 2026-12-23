// 알림 켜기, 바꾸기, 끄기와 앱을 열 때 맞추기 (007 contracts/frontend-push.md 3, 4장).
// 화면 상태와 휴대폰 기능은 composables/usePushAlerts.js가 넣어 준다

const SAVED = 'ondongne.push'
const PENDING_OFF = 'ondongne.push.off'

/** code: BLOCKED(막음), DISMISSED(고르지 않고 닫음), UNAVAILABLE(휴대폰이 알림 주소를 주지 않음) */
export class PushError extends Error {
  constructor(code) {
    super(code)
    this.name = 'PushError'
    this.code = code
  }
}

/**
 * state: { config, permission, saved, justOn }를 읽고 쓴다
 * device: 브라우저의 알림 기능 (utils/pushDevice.js)
 * api: { getConfig, save, status, off }
 */
export function createPushClient({ state, device, api, storage }) {
  let opening = null

  const readOff = () => storage.get(PENDING_OFF) ?? []
  const writeOff = (list) => storage.set(PENDING_OFF, list.length ? list : null)

  function setSaved(saved) {
    state.saved = saved
    storage.set(SAVED, saved)
  }

  function remember(endpoint, res) {
    const { regionCode, regionName, radiusKm, demoDevice } = res
    setSaved({ endpoint, regionCode, regionName, radiusKm, demoDevice: Boolean(demoDevice) })
  }

  // 서버가 이 휴대폰을 잊게 한다. 통신이 끊겼으면 적어 두었다가 다음에 앱을 열 때 보낸다
  function queueOff(endpoint) {
    if (endpoint) writeOff([...new Set([...readOff(), endpoint])])
  }

  async function flushOff() {
    for (const endpoint of readOff()) {
      if (endpoint !== state.saved?.endpoint) {
        try {
          await api.off(endpoint)
        } catch (err) {
          if (!(err?.status >= 400 && err.status < 500 && err.status !== 429)) continue
        }
      }
      writeOff(readOff().filter((e) => e !== endpoint))
    }
  }

  async function closeNotifications() {
    for (const n of await device.notifications()) n.close()
  }

  async function loadConfig() {
    if (state.config) return
    state.config = await api.getConfig().catch(() => null)
  }

  // 서명 키가 바뀌면 예전 구독으로는 받을 수 없어 새로 만든다
  async function subscribe() {
    const { publicKey } = state.config
    const old = await device.subscription()
    if (old && device.keyOf(old) === publicKey) return { sub: old, created: false }
    if (old) await drop(old)
    try {
      return { sub: await device.subscribe(publicKey), created: true }
    } catch {
      throw new PushError('UNAVAILABLE')
    }
  }

  async function drop(sub) {
    queueOff(sub.endpoint)
    await sub.unsubscribe().catch(() => {})
  }

  async function register(region, radiusKm) {
    const { sub, created } = await subscribe()
    const { endpoint, keys } = sub.toJSON()
    try {
      const { p256dh, auth } = keys
      remember(
        endpoint,
        await api.save({
          endpoint,
          keys: { p256dh, auth },
          regionCode: region.code,
          regionName: region.name,
          radiusKm,
        }),
      )
    } catch (err) {
      // 답을 못 받았을 뿐 서버에는 저장됐을 수 있어 끄기도 적어 둔다
      if (created) await drop(sub)
      throw err
    }
    writeOff(readOff().filter((e) => e !== endpoint))
  }

  /** 켜기. 아이폰은 누른 동작에서 권한 창이 바로 이어져야 해서 가장 먼저 묻는다 */
  async function turnOn(region, radiusKm) {
    const asked = device.requestPermission()
    state.permission = await asked
    if (state.permission === 'denied') throw new PushError('BLOCKED')
    if (state.permission !== 'granted') throw new PushError('DISMISSED')
    await register(region, radiusKm)
    state.justOn = true
    flushOff()
  }

  const change = (region, radiusKm) => register(region, radiusKm)

  /** 끄기. 서버에 닿지 못해도 이 휴대폰에서는 바로 꺼진다 */
  async function turnOff() {
    const sub = await device.subscription()
    queueOff(state.saved?.endpoint)
    if (sub) await drop(sub)
    await closeNotifications()
    setSaved(null)
    state.justOn = false
    await flushOff()
  }

  async function sync() {
    state.permission = device.permission()
    state.saved ??= storage.get(SAVED)
    await loadConfig()
    if (state.saved && state.permission !== 'granted') {
      queueOff(state.saved.endpoint)
      setSaved(null)
    }
    await flushOff()
    if (!state.saved || !state.config?.enabled) return

    const { saved } = state
    const sub = await device.subscription()
    if (sub && device.keyOf(sub) === state.config.publicKey) {
      const known = await api.status(sub.endpoint).catch(() => null)
      if (!known) return // 확인하지 못했을 뿐이면 켜 둔 대로 둔다
      if (state.saved !== saved) return // 기다리는 사이 바꾸거나 껐다
      if (known.enabled) return remember(sub.endpoint, known)
    }
    try {
      await register({ code: saved.regionCode, name: saved.regionName }, saved.radiusKm)
      if (saved.endpoint !== state.saved.endpoint) queueOff(saved.endpoint)
    } catch {
      queueOff(saved.endpoint)
      setSaved(null)
    }
    await flushOff()
  }

  /** 앱을 열거나 다시 앞으로 가져왔을 때. 실패해도 화면에 알리지 않는다 (FR-019) */
  function syncOnOpen() {
    opening ??= sync()
      .catch(() => {})
      .finally(() => (opening = null))
    return opening
  }

  /** 휴대폰 설정에서 막거나 푼 것을 다시 읽는다 */
  const refreshPermission = () => (state.permission = device.permission())

  return { turnOn, change, turnOff, syncOnOpen, refreshPermission }
}
