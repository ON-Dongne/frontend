<script setup>
// 대략 위치(coordPrecision REGION) 경보를 핀 대신 점선 원으로 보인다 (003 FR-014, T052).
// 시군구 중심 좌표라 정확한 지점이 아님을 알 수 있게 반경을 넓게 둔다. 반경은 관제 지도(AdminAlertMap)와 같다.
import { watch, onBeforeUnmount } from 'vue'
import { CANVAS_TOKENS } from '@/styles/canvasTokens'
import { REGION_RADIUS_M } from '@/utils/coordPrecision'

const props = defineProps({
  map: { type: Object, default: null },
  kakao: { type: Object, default: null },
  center: { type: Object, default: null },
  radiusM: { type: Number, default: REGION_RADIUS_M },
})

let circle = null

function clear() {
  circle?.setMap(null)
  circle = null
}

function redraw() {
  clear()
  const { map, kakao, center } = props
  if (!map || !kakao?.maps || center?.lat == null || center?.lng == null) return
  circle = new kakao.maps.Circle({
    map,
    center: new kakao.maps.LatLng(center.lat, center.lng),
    radius: props.radiusM,
    strokeWeight: 2,
    strokeStyle: 'dash',
    strokeColor: CANVAS_TOKENS.BRAND,
    strokeOpacity: 0.8,
    fillColor: CANVAS_TOKENS.BRAND,
    fillOpacity: 0.06,
    zIndex: 2,
  })
}

watch([() => props.map, () => props.kakao, () => props.center, () => props.radiusM], redraw, {
  immediate: true,
})
onBeforeUnmount(clear)
</script>

<template>
  <span hidden />
</template>
