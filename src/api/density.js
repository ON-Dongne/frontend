import { request } from './client'
import { alerts } from '@/mocks/alerts'
import { mockRoadFootprints } from '@/mocks/roads'

const mockSyntheticStore = new Map()

function buildMockDensity(alertId) {
  const numericId = Number(alertId)
  const alert = alerts.find((a) => a.alertId === numericId)
  if (!alert || alert.status !== 'ACTIVE') return null

  const baseCells = [
    { cellHash: 'wydm6fc0', participantCount: 1, level: 1 },
    { cellHash: 'wydm6fc4', participantCount: 3, level: 2 },
    { cellHash: 'wydm6f8z', participantCount: 6, level: 3 },
  ]
  const syntheticCount = mockSyntheticStore.get(numericId) ?? 0
  const cells = syntheticCount
    ? baseCells.map((cell, idx) => {
        const total = cell.participantCount + (idx === 0 ? syntheticCount : Math.ceil(syntheticCount / 2))
        const level = total >= 5 ? 3 : total >= 3 ? 2 : 1
        return { ...cell, participantCount: total, level }
      })
    : baseCells

  return {
    alertId: numericId,
    updatedAt: new Date().toISOString(),
    cells,
    roads: mockRoadFootprints(numericId, syntheticCount),
  }
}

export const getAlertDensity = (alertId, options = {}) =>
  request('GET', `/alerts/${alertId}/density`, {
    ...options,
    mock: () => buildMockDensity(alertId),
  })

// 공개된 발길이 하나라도 있는 진행 중 경보 번호 (004 contracts/density.md 1-1)
export const getFootprintAlertIds = (options = {}) =>
  request('GET', '/alerts/footprints', {
    ...options,
    mock: () => ({
      alertIds: alerts
        .filter((a) => a.status === 'ACTIVE' && buildMockDensity(a.alertId)?.cells.length)
        .map((a) => a.alertId),
    }),
  })

export const injectSyntheticTracks = (alertId, body, options = {}) =>
  request('POST', `/admin/alerts/${alertId}/synthetic-tracks`, {
    ...options,
    body,
    mock: () => {
      const numericId = Number(alertId)
      const count = Number(body?.participantCount ?? 0)
      const pointsPer = Number(body?.pointsPerParticipant ?? 60)
      mockSyntheticStore.set(numericId, (mockSyntheticStore.get(numericId) ?? 0) + count)
      return {
        alertId: numericId,
        batchId: `mock-${Date.now()}`,
        participantCount: count,
        pointsInserted: count * pointsPer,
        cellsUpdated: 3,
        elapsedMs: 18,
      }
    },
  })

export const deleteSyntheticTracks = (alertId, options = {}) =>
  request('DELETE', `/admin/alerts/${alertId}/synthetic-tracks`, {
    ...options,
    mock: () => {
      const numericId = Number(alertId)
      const removed = mockSyntheticStore.get(numericId) ?? 0
      mockSyntheticStore.delete(numericId)
      return {
        alertId: numericId,
        deletedSyntheticSessions: removed,
        deletedSyntheticPoints: removed * 60,
        recalculatedCells: 3,
      }
    },
  })
