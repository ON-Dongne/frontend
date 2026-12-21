// 목 모드에서 시작한 수색을 새로 고침 뒤에도 /searches/active가 돌려주도록 탭 단위로 보관한다
const MOCK_ACTIVE_KEY = 'ondongne.mockActiveSearch'

function readMockActive() {
  try {
    const raw = sessionStorage.getItem(MOCK_ACTIVE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeMockActive(session) {
  try {
    if (session) sessionStorage.setItem(MOCK_ACTIVE_KEY, JSON.stringify(session))
    else sessionStorage.removeItem(MOCK_ACTIVE_KEY)
  } catch {
    // ignore
  }
}

export const mockSearchSession = (alertId = 1) => ({
  sessionId: 42,
  alertId: Number(alertId),
  status: 'ACTIVE',
  resumed: false,
  startedAt: new Date(Date.now() - 180_000).toISOString(),
  distanceM: 0,
  validPointCount: 0,
  lastClientSeq: 0,
  segments: [],
})

// POST /alerts/{id}/searches: 같은 경보면 이어 하고, 아니면 새로 시작한다
export const mockStartOrResume = (alertId) => {
  const current = readMockActive()
  if (current && current.alertId === Number(alertId)) {
    return { ...current, resumed: true }
  }
  const created = mockSearchSession(alertId)
  writeMockActive(created)
  return created
}

// GET /searches/active: 진행 중 목 수색이 없으면 null(204와 같음)
export const mockActiveSearch = () => readMockActive()

export const mockGetSearchSession = (sessionId) => {
  const current = readMockActive()
  return { ...(current ?? mockSearchSession(1)), sessionId: Number(sessionId), resumed: true }
}

// POST /searches/{id}/tracks: 받은 점을 누적해 거리·구간을 돌려준다(점당 18m로 어림)
export const mockTrackBatchResponse = (sessionId, points = []) => {
  const current = readMockActive() ?? mockSearchSession(1)
  const accepted = points.filter((p) => (p.accuracyM ?? 0) <= 50)
  const prevPath = current.segments?.[0] ?? []
  const path = [...prevPath, ...accepted.map((p) => ({ lat: p.lat, lng: p.lng, recordedAt: p.recordedAt }))]
  const lastSeq = points.reduce((max, p) => Math.max(max, p.clientSeq ?? 0), current.lastClientSeq ?? 0)
  const next = {
    ...current,
    sessionId: Number(sessionId),
    distanceM: path.length > 1 ? (path.length - 1) * 18 : 0,
    validPointCount: path.length,
    lastClientSeq: lastSeq,
    segments: path.length ? [path] : [],
  }
  writeMockActive(next)
  return {
    sessionId: next.sessionId,
    status: 'ACTIVE',
    distanceM: next.distanceM,
    validPointCount: next.validPointCount,
    lastClientSeq: next.lastClientSeq,
    batch: {
      receivedCount: points.length,
      acceptedCount: accepted.length,
      duplicateCount: 0,
      rejectedAccuracyCount: points.length - accepted.length,
      rejectedSpeedCount: 0,
    },
    segments: next.segments,
  }
}

// PATCH /searches/{id}/finish (002 US3에서 화면 연결)
export const mockFinishSearch = (sessionId) => {
  const current = readMockActive() ?? mockSearchSession(1)
  writeMockActive(null)
  return {
    sessionId: Number(sessionId),
    alertId: current.alertId,
    status: 'COMPLETED',
    startedAt: current.startedAt,
    endedAt: new Date().toISOString(),
    durationSeconds: Math.max(0, Math.round((Date.now() - new Date(current.startedAt).getTime()) / 1000)),
    distanceM: current.distanceM,
    validPointCount: current.validPointCount,
  }
}
