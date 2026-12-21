import { ref } from 'vue'

const FALLBACK = { lat: 37.5006, lng: 127.0364 } // 역삼동

// 권한 거부·미지원이면 FALLBACK 좌표를 쓰고 denied=true (HomeView.vue 호환 유지)
export function useGeolocation() {
  const coords = ref(FALLBACK)
  const address = ref('역삼동 ○○길 12')
  const denied = ref(false)

  const locate = () =>
    new Promise((resolve) => {
      if (!navigator.geolocation) {
        denied.value = true
        return resolve(coords.value)
      }
      navigator.geolocation.getCurrentPosition(
        (p) => {
          denied.value = false
          coords.value = { lat: p.coords.latitude, lng: p.coords.longitude }
          resolve(coords.value)
        },
        () => {
          denied.value = true
          resolve(coords.value)
        },
        { timeout: 5000 },
      )
    })

  return { coords, address, denied, locate }
}

function mapPositionPoint(pos) {
  return {
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    accuracyM: Number((pos.coords.accuracy ?? 0).toFixed(2)),
    recordedAt: new Date(pos.timestamp || Date.now()).toISOString(),
  }
}

export function geolocationEnvironmentError() {
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return {
      ok: false,
      reason: 'INSECURE_CONTEXT',
      message: '위치 기능은 HTTPS 보안 연결에서만 사용할 수 있습니다.',
    }
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      ok: false,
      reason: 'UNSUPPORTED',
      message: '이 브라우저에서는 위치 추적을 지원하지 않습니다.',
    }
  }
  return null
}

/**
 * 수색 시작 전 위치 권한과 현재 좌표를 확인한다 (FR-008, FR-009).
 */
export function requestPermissionAndLocate(timeout = 10000) {
  const envError = geolocationEnvironmentError()
  if (envError) return Promise.resolve(envError)

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ ok: true, point: mapPositionPoint(pos) }),
      (err) => {
        if (err?.code === 1) {
          resolve({
            ok: false,
            reason: 'DENIED',
            message: '위치 권한이 거부되어 수색을 시작할 수 없습니다.',
          })
          return
        }
        resolve({
          ok: false,
          reason: 'UNAVAILABLE',
          message: '현재 위치를 확인하지 못했습니다. GPS 상태를 확인한 뒤 다시 시도해 주세요.',
        })
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout },
    )
  })
}

/**
 * 수색 중 연속 위치 추적을 시작하고 중지 함수를 돌려준다.
 */
export function startPositionWatch(onPoint, onError) {
  const envError = geolocationEnvironmentError()
  if (envError) {
    onError?.(envError)
    return () => {}
  }
  const watchId = navigator.geolocation.watchPosition(
    (pos) => onPoint?.(mapPositionPoint(pos)),
    (err) => {
      onError?.({
        reason: err?.code === 1 ? 'DENIED' : 'UNAVAILABLE',
        message:
          err?.code === 1
            ? '위치 권한이 해제되어 기록을 이어갈 수 없습니다.'
            : 'GPS 신호를 일시적으로 수신하지 못했습니다.',
      })
    },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
  )
  return () => navigator.geolocation.clearWatch(watchId)
}
