<script setup>
import { watch, onBeforeUnmount } from 'vue'
import { CANVAS_TOKENS } from '@/styles/canvasTokens'

const props = defineProps({
  map: { type: Object, default: null },
  kakao: { type: Object, default: null },
  segments: { type: Array, default: () => [] },
})

let polylines = []

function clearPolylines() {
  polylines.forEach((line) => line.setMap(null))
  polylines = []
}

function redraw() {
  clearPolylines()
  if (!props.map || !props.kakao?.maps || !Array.isArray(props.segments)) return

  for (const segment of props.segments) {
    if (!Array.isArray(segment) || !segment.length) continue
    const path = segment.map((pt) => new props.kakao.maps.LatLng(pt.lat, pt.lng))
    if (path.length === 1) {
      path.push(path[0])
    }
    const line = new props.kakao.maps.Polyline({
      map: props.map,
      path,
      strokeWeight: 5,
      strokeColor: CANVAS_TOKENS.ME,
      strokeOpacity: 0.9,
      strokeStyle: 'solid',
      zIndex: 2,
    })
    polylines.push(line)
  }
}

// 지도·SDK 객체는 깊게 보지 않는다. Polyline이 지도 내부를 바꿔 다시 그리기가 무한 반복된다
watch([() => props.map, () => props.kakao], () => redraw(), { immediate: true })
watch(() => props.segments, () => redraw(), { deep: true })

onBeforeUnmount(clearPolylines)
</script>

<template>
  <span hidden aria-hidden="true"></span>
</template>
