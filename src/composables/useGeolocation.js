import { ref } from 'vue'

const FALLBACK = { lat: 37.5006, lng: 127.0364 } // 역삼동

// 권한 거부·미지원이면 FALLBACK 좌표를 쓰고 denied=true
// address: 카카오 로컬 연동 전까지 고정값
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
