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
 * api: { getConfig, save, status, off }, getAlert(id): 해제됐으면 null
 */
export function createPushClient({ state, device, api, getAlert, storage }) {
  let opening = null
  let renewing = null // 앱을 열 때 다시 등록하는 일. 켜기와 바꾸기는 이것이 끝난 뒤에 한다
  let offs = 0 // 끈 횟수. 기다리는 사이에 껐는지 본다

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

  async function closeNotifications(match = () => true) {
    for (const n of await device.notifications()) if (match(n.data)) n.close()
  }

  // 해제 알림은 남긴다. 실종자 정보가 없고 아직 못 읽었을 수 있다
  const aboutAlert = (alertId) => (data) =>
    data.kind !== 'RELEASED' && Number(data.alertId) === Number(alertId)

  /** 이 경보의 알림을 닫는다. 앱이 해제를 먼저 알았을 때 쓴다 */
  const closeAlert = (alertId) => closeNotifications(aboutAlert(alertId))

  /** 떠 있는 경보 알림 가운데 해제된 것을 닫는다. 확인하지 못하면 그대로 둔다 (FR-017a) */
  async function closeReleased() {
    const shown = (await device.notifications()).filter((n) => n.data.kind !== 'RELEASED')
    const ids = [...new Set(shown.map((n) => Number(n.data.alertId)))]
    await Promise.all(
      ids.map(async (id) => {
        const alert = await getAlert(id).catch(() => undefined)
        if (alert === null) await closeAlert(id)
      }),
    )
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

  /** 기다리는 사이에 껐으면 저장하지 않고 false를 준다 */
  async function register(region, radiusKm) {
    const before = offs
    const { sub, created } = await subscribe()
    const { endpoint, keys } = sub.toJSON()
    try {
      const { p256dh, auth } = keys
      const res = await api.save({
        endpoint,
        keys: { p256dh, auth },
        regionCode: region.code,
        regionName: region.name,
        radiusKm,
      })
      if (offs === before) remember(endpoint, res)
    } catch (err) {
      // 답을 못 받았을 뿐 서버에는 저장됐을 수 있어 끄기도 적어 둔다
      if (created || offs !== before) await drop(sub)
      throw err
    }
    if (offs !== before) {
      // 끄기보다 늦게 저장됐을 수 있어 한 번 더 지운다 (FR-007)
      await sub.unsubscribe().catch(() => {})
      queueOff(endpoint)
      await flushOff()
      return false
    }
    writeOff(readOff().filter((e) => e !== endpoint))
    return true
  }

  /** 켜기. 아이폰은 누른 동작에서 권한 창이 바로 이어져야 해서 가장 먼저 묻는다 */
  async function turnOn(region, radiusKm) {
    const asked = device.requestPermission()
    state.permission = await asked
    if (state.permission === 'denied') throw new PushError('BLOCKED')
    if (state.permission !== 'granted') throw new PushError('DISMISSED')
    await renewing
    state.justOn = await register(region, radiusKm)
    flushOff()
  }

  async function change(region, radiusKm) {
    await renewing
    await register(region, radiusKm)
  }

  /** 끄기. 서버에 닿지 못해도 이 휴대폰에서는 바로 꺼진다 */
  async function turnOff() {
    offs++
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
    await closeReleased()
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
    renewing = renew(saved).finally(() => (renewing = null))
    await renewing
    await flushOff()
  }

  async function renew(saved) {
    try {
      const on = await register({ code: saved.regionCode, name: saved.regionName }, saved.radiusKm)
      if (on && saved.endpoint !== state.saved.endpoint) queueOff(saved.endpoint)
    } catch {
      queueOff(saved.endpoint)
      setSaved(null)
    }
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

  return { turnOn, change, turnOff, syncOnOpen, closeAlert, refreshPermission, remember }
}
