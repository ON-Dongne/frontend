<script setup>
import { watch, onBeforeUnmount } from 'vue'
import { CANVAS_TOKENS } from '@/styles/canvasTokens'
import { decodeGeohashBounds } from '@/utils/geohash'

const props = defineProps({
  map: { type: Object, default: null },
  kakao: { type: Object, default: null },
  cells: { type: Array, default: () => [] },
  autoFit: { type: Boolean, default: false },
  fitKey: { type: [Number, String], default: null },
})

let rectangles = []
let fittedKey = null

// 색만으로 단계를 가리지 않게 테두리를 짙게 두른다. 색은 간 길과 같다
const PALETTE = [1, 2, 3].map((level) => ({
  fillColor: CANVAS_TOKENS[`DENSITY_${level}`],
  strokeColor: CANVAS_TOKENS[`DENSITY_${level}_EDGE`],
}))

function clearRectangles() {
  rectangles.forEach((rect) => rect.setMap(null))
  rectangles = []
}

function redraw() {
  clearRectangles()
  if (!props.map || !props.kakao?.maps || !Array.isArray(props.cells)) return

  const combinedBounds = new props.kakao.maps.LatLngBounds()
  let drawnCount = 0

  for (const cell of props.cells) {
    if (!cell || !cell.participantCount || cell.participantCount < 1) continue
    const palette = PALETTE[Number(cell.level) - 1]
    if (!palette) continue
    const bounds = decodeGeohashBounds(cell.cellHash)
    if (!bounds) continue

    const sw = new props.kakao.maps.LatLng(bounds.sw.lat, bounds.sw.lng)
    const ne = new props.kakao.maps.LatLng(bounds.ne.lat, bounds.ne.lng)
    combinedBounds.extend(sw)
    combinedBounds.extend(ne)
    drawnCount += 1

    const rect = new props.kakao.maps.Rectangle({
      map: props.map,
      bounds: new props.kakao.maps.LatLngBounds(sw, ne),
      ...palette,
      strokeWeight: 2,
      strokeOpacity: 0.9,
      strokeStyle: 'solid',
      fillOpacity: 0.6,
      zIndex: 1,
    })
    rectangles.push(rect)
  }

  const targetFitKey = String(props.fitKey ?? 'default')
  if (props.autoFit && drawnCount > 0 && fittedKey !== targetFitKey) {
    props.map.setBounds(combinedBounds, 28, 20, 56, 20)
    if (typeof props.map.getLevel === 'function' && props.map.getLevel() < 3) {
      props.map.setLevel(3)
    }
    fittedKey = targetFitKey
  }
}

watch(
  () => props.fitKey,
  () => {
    fittedKey = null
  },
)
watch([() => props.map, () => props.kakao], () => redraw(), { immediate: true, flush: 'post' })
watch(() => props.cells, () => redraw(), { deep: true, flush: 'post' })

onBeforeUnmount(clearRectangles)
</script>

<template>
  <span hidden></span>
</template>
