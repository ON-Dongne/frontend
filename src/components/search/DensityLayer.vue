<script setup>
import { watch, onBeforeUnmount } from 'vue'
import { CANVAS_TOKENS } from '@/styles/canvasTokens'
import { decodeGeohashBounds } from '@/utils/geohash'

const props = defineProps({
  map: { type: Object, default: null },
  kakao: { type: Object, default: null },
  cells: { type: Array, default: () => [] },
  showLegend: { type: Boolean, default: true },
})

let rectangles = []

function colorForLevel(level) {
  if (level === 1) return [CANVAS_TOKENS.DENSITY_1, 0.38]
  if (level === 2) return [CANVAS_TOKENS.DENSITY_2, 0.48]
  if (level === 3) return [CANVAS_TOKENS.DENSITY_3, 0.58]
  return null
}

function clearRectangles() {
  rectangles.forEach((rect) => rect.setMap(null))
  rectangles = []
}

function redraw() {
  clearRectangles()
  if (!props.map || !props.kakao?.maps || !Array.isArray(props.cells)) return

  for (const cell of props.cells) {
    if (!cell || !cell.participantCount || cell.participantCount < 1) continue
    const palette = colorForLevel(Number(cell.level))
    if (!palette) continue
    const bounds = decodeGeohashBounds(cell.cellHash)
    if (!bounds) continue

    const [fillColor, fillOpacity] = palette
    const rect = new props.kakao.maps.Rectangle({
      map: props.map,
      bounds: new props.kakao.maps.LatLngBounds(
        new props.kakao.maps.LatLng(bounds.sw.lat, bounds.sw.lng),
        new props.kakao.maps.LatLng(bounds.ne.lat, bounds.ne.lng),
      ),
      strokeWeight: 0,
      fillColor,
      fillOpacity,
      zIndex: 1,
    })
    rectangles.push(rect)
  }
}

watch([() => props.map, () => props.kakao], () => redraw(), { immediate: true })
watch(() => props.cells, () => redraw(), { deep: true })

onBeforeUnmount(clearRectangles)
</script>

<template>
  <div v-if="showLegend" class="density-legend" role="note" aria-label="발길 밀집도 범례">
    <p class="legend-title">많이 지나간 길일수록 진하게 보여요</p>
    <div class="legend-items">
      <span class="legend-item">
        <i class="swatch swatch-0" aria-hidden="true"></i>
        안 감
      </span>
      <span class="legend-item">
        <i class="swatch swatch-1" aria-hidden="true"></i>
        1~2명
      </span>
      <span class="legend-item">
        <i class="swatch swatch-2" aria-hidden="true"></i>
        3~4명
      </span>
      <span class="legend-item">
        <i class="swatch swatch-3" aria-hidden="true"></i>
        5명+
      </span>
    </div>
  </div>
</template>

<style scoped>
.density-legend {
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: 8px;
  z-index: 2;
  padding: 6px 10px;
  border-radius: 10px;
  background: var(--map-label-bg);
  color: var(--ink);
  border: 1px solid var(--line);
  pointer-events: none;
}
.legend-title {
  margin: 0 0 4px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.3;
}
.legend-items {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  font-size: 11px;
  color: var(--mute);
}
.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.swatch {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 3px;
  border: 1px solid var(--line);
}
.swatch-0 {
  background: var(--card);
}
.swatch-1 {
  background: var(--density-1);
  border-color: var(--density-1);
}
.swatch-2 {
  background: var(--density-2);
  border-color: var(--density-2);
}
.swatch-3 {
  background: var(--density-3);
  border-color: var(--density-3);
}
</style>
