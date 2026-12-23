// 카카오 지도 SDK를 한 번만 불러온다. 키가 없거나 실패하면 reject → 화면은 회색 지도(MapPlaceholder)로 대신한다.
let loading = null

export function loadKakaoMap() {
  if (loading) return loading
  loading = new Promise((resolve, reject) => {
    if (window.kakao?.maps) return window.kakao.maps.load(() => resolve(window.kakao))
    const key = import.meta.env.VITE_KAKAO_JS_KEY
    if (!key) return reject(new Error('VITE_KAKAO_JS_KEY 없음'))

    const script = document.createElement('script')
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${key}&autoload=false&libraries=services`
    script.onload = () => window.kakao.maps.load(() => resolve(window.kakao))
    script.onerror = () => reject(new Error('카카오 지도 SDK 로드 실패'))
    document.head.append(script)
  }).catch((e) => {
    loading = null // 다음 화면에서 다시 시도
    throw e
  })
  return loading
}

// 반경(km)에 맞는 지도 확대 수준
export const levelForRadius = (km) => ({ 1: 6, 2: 7, 3: 8, 5: 8 })[km] ?? 7

// 위도·경도에서 m 단위로 이동한 좌표
export function offsetMeters({ lat, lng }, northM, eastM) {
  const dLat = northM / 111320
  const dLng = eastM / (111320 * Math.cos((lat * Math.PI) / 180))
  return { lat: lat + dLat, lng: lng + dLng }
}

// 좌표 → 주소 (도로명 우선). SDK를 못 쓰면 null
export async function addressOf({ lat, lng }) {
  const kakao = await loadKakaoMap().catch(() => null)
  if (!kakao?.maps.services) return null
  return new Promise((resolve) => {
    new kakao.maps.services.Geocoder().coord2Address(lng, lat, (result, status) => {
      if (status !== kakao.maps.services.Status.OK || !result[0]) return resolve(null)
      const { road_address: road, address } = result[0]
      resolve(road?.address_name ?? address?.address_name ?? null)
    })
  })
}
