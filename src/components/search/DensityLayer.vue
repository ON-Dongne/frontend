<script setup>
import { watch, onBeforeUnmount } from 'vue'
import { CANVAS_TOKENS } from '@/styles/canvasTokens'
import { decodeGeohashBounds } from '@/utils/geohash'
import DensityLegend from '@/components/search/DensityLegend.vue'

const props = defineProps({
  map: { type: Object, default: null },
  kakao: { type: Object, default: null },
  cells: { type: Array, default: () => [] },
  showLegend: { type: Boolean, default: true },
  autoFit: { type: Boolean, default: false },
  fitKey: { type: [Number, String], default: null },
})

let rectangles = []
let fittedKey = null

function colorForLevel(level) {
  if (level === 1) {
    return {
      fillColor: CANVAS_TOKENS.DENSITY_1,
      fillOpacity: 0.58,
      strokeColor: CANVAS_TOKENS.DENSITY_2,
      strokeOpacity: 0.78,
    }
  }
  if (level === 2) {
    return {
      fillColor: CANVAS_TOKENS.DENSITY_2,
      fillOpacity: 0.62,
      strokeColor: CANVAS_TOKENS.GO,
      strokeOpacity: 0.85,
    }
  }
  if (level === 3) {
    return {
      fillColor: CANVAS_TOKENS.DENSITY_3,
      fillOpacity: 0.68,
      strokeColor: CANVAS_TOKENS.DANGER,
      strokeOpacity: 0.9,
    }
  }
  return null
}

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
    const palette = colorForLevel(Number(cell.level))
    if (!palette) continue
    const bounds = decodeGeohashBounds(cell.cellHash)
    if (!bounds) continue

    const sw = new props.kakao.maps.LatLng(bounds.sw.lat, bounds.sw.lng)
    const ne = new props.kakao.maps.LatLng(bounds.ne.lat, bounds.ne.lng)
    combinedBounds.extend(sw)
    combinedBounds.extend(ne)
    drawnCount += 1

    const { fillColor, fillOpacity, strokeColor, strokeOpacity } = palette
    const rect = new props.kakao.maps.Rectangle({
      map: props.map,
      bounds: new props.kakao.maps.LatLngBounds(sw, ne),
      strokeWeight: 1,
      strokeColor,
      strokeOpacity,
      strokeStyle: 'solid',
      fillColor,
      fillOpacity,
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
  <DensityLegend v-if="showLegend" class="on-map" />
</template>

<style scoped>
.on-map {
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: 8px;
  z-index: 2;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--map-label-bg);
  pointer-events: none;
}
</style>
