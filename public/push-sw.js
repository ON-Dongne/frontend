// 우리 동네 알림을 받아 띄운다 (007 contracts/frontend-push.md 1장). vite.config.js의 importScripts로 sw.js에 붙는다.
// 화면에 적는 글은 서버가 만들어 보낸다. 고치면 src/utils/pushSw.test.js를 함께 본다
;(() => {
  const CHECK_MS = 3000
  const BLINK_MS = 1000

  // 한국 시각 밤 9시부터 아침 7시까지. 늦게 도착해 밤에 뜨는 알림도 소리를 끈다
  function isNight() {
    const hour = new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCHours()
    return hour >= 21 || hour < 7
  }

  async function shownFor(alertIds) {
    const all = await self.registration.getNotifications()
    return all.filter((n) => n.data?.app === 'ondongne' && alertIds.includes(n.data.alertId))
  }

  async function show({ title, body }, { kind, alertId, silent, clear = [alertId] }) {
    const quiet = silent || isNight()
    // tag로 자리가 바뀌지 않는 휴대폰을 위해 먼저 닫는다
    for (const n of await shownFor(clear)) n.close()
    await self.registration.showNotification(title, {
      body,
      tag: `alert-${alertId}`,
      silent: quiet,
      renotify: kind === 'RELEASED' && !quiet,
      icon: '/pwa-192x192.png',
      badge: '/push-badge.png',
      lang: 'ko',
      data: { app: 'ondongne', kind, alertId },
    })
  }

  // 띄우기 직전에 아직 찾는 중인지 확인한다. 실종자 정보는 확인됐을 때만 보인다 (FR-016)
  async function check(alertId) {
    try {
      const res = await fetch(`/api/alerts/${alertId}`, {
        cache: 'no-store',
        credentials: 'omit',
        signal: AbortSignal.timeout(CHECK_MS),
      })
      if (res.status === 404) return 'RELEASED'
      return res.ok && (await res.json()).joinable === true ? 'OPEN' : 'UNSURE'
    } catch {
      return 'UNSURE'
    }
  }

  async function onAlert(msg) {
    const now = await check(msg.alertId)
    if (now === 'OPEN') return show(msg, msg)
    if (now === 'UNSURE') return show(msg.plain, msg)
    // 해제된 뒤에 늦게 온 것이라 소리를 내지 않는다
    return show(msg.released, { ...msg, kind: 'RELEASED', silent: true })
  }

  // 경보 상태가 바뀌었다는 글은 떠 있는 처음 알림의 자리만 바꾼다
  async function onHidden(msg) {
    const shown = await shownFor([msg.alertId])
    if (shown.some((n) => n.data.kind !== 'RELEASED')) return show(msg, msg)
    if ((await self.registration.getNotifications()).length) return
    // 아무것도 띄우지 않으면 크롬이 영어로 된 기본 알림을 대신 띄운다. 소리 없이 띄웠다가 닫는다.
    // 크롬은 이 처리가 끝난 뒤에 떠 있는 알림을 세므로 기다리지 않고 잠시 뒤에 닫는다
    await show(msg, { ...msg, silent: true })
    setTimeout(async () => {
      const left = await shownFor([msg.alertId])
      for (const n of left) if (n.data.kind === 'HIDDEN') n.close()
    }, BLINK_MS)
  }

  self.addEventListener('push', (event) => {
    const msg = event.data?.json()
    if (!msg) return
    // 모르는 형식(v)이나 종류는 받은 제목과 내용만 보인다 (contracts/push-delivery.md 1장)
    const known = msg.v === 1 ? { ALERT: onAlert, HIDDEN: onHidden }[msg.kind] : null
    event.waitUntil(known ? known(msg) : show(msg, msg))
  })

  self.addEventListener('notificationclick', (event) => {
    const { app, alertId } = event.notification.data ?? {}
    if (app !== 'ondongne') return
    event.notification.close()
    event.waitUntil(open(alertId))
  })

  // 열린 창은 주소를 바꾸지 않고 앱에 맡긴다. 수색 중이던 위치 기록이 끊기지 않는다 (FR-011)
  async function open(alertId) {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const found =
      windows.find((w) => w.focused) ??
      windows.find((w) => w.visibilityState === 'visible') ??
      windows[0]
    if (!found) return self.clients.openWindow(`/alerts/${alertId}?from=push`)
    found.postMessage({ type: 'OPEN_ALERT', alertId })
    return found.focus()
  }
})()
