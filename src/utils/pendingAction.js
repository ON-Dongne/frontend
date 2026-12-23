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
  const action = readPendingAction()
  clearPendingAction()
  return action
}

/**
 * 새로 고친 뒤 이어서 시작할 경보 번호. 한 번 꺼내면 지워져 저절로 반복하지 않는다.
 * 그사이 다른 화면으로 갔으면 시작하지 않는다. 로그인을 기다리는 동작은 건드리지 않는다.
 */
export function takeStartAfterReload(currentPath) {
  const action = readPendingAction()
  if (!action?.afterReload) return null
  clearPendingAction()
  return action.to === currentPath ? Number(action.alertId) : null
}

function readPendingAction() {
  let raw
  try {
    raw = sessionStorage.getItem(PENDING_ACTION_KEY)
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
