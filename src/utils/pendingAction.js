const PENDING_ACTION_KEY = 'ondongne.pendingAction'
const TTL_MS = 15 * 60 * 1000

export function savePendingAction(action) {
  try {
    const payload = { ...action, createdAt: Date.now() }
    sessionStorage.setItem(PENDING_ACTION_KEY, JSON.stringify(payload))
  } catch {
    // sessionStorage 차단 환경에서도 앱 동작을 멈추지 않는다
  }
}

export function clearPendingAction() {
  try {
    sessionStorage.removeItem(PENDING_ACTION_KEY)
  } catch {
    // ignore
  }
}

export function consumePendingAction() {
  let raw
  try {
    raw = sessionStorage.getItem(PENDING_ACTION_KEY)
    sessionStorage.removeItem(PENDING_ACTION_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed.createdAt !== 'number') return null
    if (Date.now() - parsed.createdAt > TTL_MS) return null
    return parsed
  } catch {
    return null
  }
}
