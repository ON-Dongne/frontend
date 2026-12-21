// 화면 자동 꺼짐 방지 (Screen Wake Lock API, FR-018, clarify Q3)
let sentinel = null
let activeRequested = false
let listening = false

async function requestSentinel() {
  if (!activeRequested || typeof navigator === 'undefined' || !navigator.wakeLock?.request) {
    return
  }
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
    return
  }
  if (sentinel) return
  try {
    const acquired = await navigator.wakeLock.request('screen')
    if (!activeRequested) {
      await acquired.release().catch(() => {})
      return
    }
    sentinel = acquired
    sentinel.addEventListener('release', () => {
      sentinel = null
    })
  } catch {
    // 미지원 또는 절전 모드 거부 시에도 수색은 중단하지 않는다
  }
}

function onVisibilityChange() {
  if (document.visibilityState === 'visible' && activeRequested) {
    requestSentinel()
  }
}

export function useWakeLock() {
  async function acquire() {
    activeRequested = true
    if (typeof document !== 'undefined' && !listening) {
      document.addEventListener('visibilitychange', onVisibilityChange)
      listening = true
    }
    await requestSentinel()
  }

  async function release() {
    activeRequested = false
    if (typeof document !== 'undefined' && listening) {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      listening = false
    }
    const current = sentinel
    sentinel = null
    if (current) {
      await current.release().catch(() => {})
    }
  }

  return { acquire, release }
}
