// 007 contracts/push-api.md 모양. 값은 모두 가상이다. 새로 고쳐도 남게 브라우저에 적어 둔다.
import { alerts } from './alerts'

const KEY = 'ondongne.push.mockServer'
const read = () => JSON.parse(localStorage.getItem(KEY) ?? '{}')
const write = (all) => localStorage.setItem(KEY, JSON.stringify(all))

export const pushDeviceMock = {
  config: () => ({ enabled: true, publicKey: 'mock-public-key' }),
  save({ endpoint, regionCode, regionName, radiusKm }) {
    const all = read()
    all[endpoint] = {
      enabled: true,
      regionCode,
      regionName,
      radiusKm,
      demoDevice: all[endpoint]?.demoDevice ?? false,
    }
    write(all)
    return all[endpoint]
  },
  status: (endpoint) => read()[endpoint] ?? { enabled: false },
  off(endpoint) {
    const all = read()
    delete all[endpoint]
    write(all)
  },
  demo(endpoint, demoDevice) {
    const all = read()
    if (!all[endpoint]) return null
    all[endpoint].demoDevice = demoDevice
    write(all)
    return all[endpoint]
  },
}

export function pushCountsMock(alertId) {
  const alert = alerts.find((a) => a.alertId === Number(alertId))
  const released = alert?.status === 'RELEASED'
  return {
    alertId: Number(alertId),
    sent: 12,
    failed: 1,
    waiting: 0,
    releasedSent: released ? 11 : 0,
    releasedFailed: 0,
  }
}
