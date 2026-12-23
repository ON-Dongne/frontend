<script setup>
// 카카오 지도. SDK를 못 불러오면(키 없음·도메인 미등록·오프라인) 회색 지도와 slot 내용을 대신 보여준다.
// markers: [{ lat, lng, type: 'alert' | 'me' | 'seen', alertId?, label?, caption? }]
//   caption은 점 옆에 붙는 이름표("마지막 목격")
//   alertId가 있으면 누를 수 있는 핀이 되고, 누르면 select-marker로 alertId를 알린다. label은 화면 낭독기용 이름
// zones: ZONES 행 (centerLat, centerLng, sizeM, searcherCount) → 사각형으로 그린다
// pick: 지도를 누르면 { lat, lng }
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { loadKakaoMap, offsetMeters } from '@/utils/kakaoMap'
import { CANVAS_TOKENS } from '@/styles/canvasTokens'
import AppSpinner from './AppSpinner.vue'
import MapPlaceholder from './MapPlaceholder.vue'

const props = defineProps({
  center: { type: Object, required: true },
  level: { type: Number, default: 5 },
  height: { type: Number, default: 200 },
  label: { type: String, default: '' },
  circleKm: { type: Number, default: 0 },
  markers: { type: Array, default: () => [] },
  zones: { type: Array, default: () => [] },
  selectedId: { type: Number, default: null },
})
const emit = defineEmits(['select-zone', 'select-marker', 'pick', 'ready'])

const el = ref(null)
const failed = ref(false)
const ready = ref(false)
let kakao = null
let map = null
let drawn = [] // 지도에 올린 도형·오버레이 (다시 그릴 때 지운다)

const COLOR = {
  on: CANVAS_TOKENS.BRAND,
  ok: CANVAS_TOKENS.OK,
  go: CANVAS_TOKENS.GO,
  me: CANVAS_TOKENS.ME,
  seen: 'var(--accent)', // HTML 오버레이에만 쓰므로 CSS 변수를 그대로 쓴다
}
const zoneFill = (n) =>
  n === 0 ? [CANVAS_TOKENS.WHITE, 0.35] : n < 3 ? [COLOR.go, 0.45] : [COLOR.ok, 0.45]

const latLng = (p) => new kakao.maps.LatLng(p.lat, p.lng)

function dot(type) {
  const color = { me: COLOR.me, seen: COLOR.seen }[type] ?? COLOR.on
  const size = type === 'me' ? 14 : 18
  return `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${color};border:3px solid ${CANVAS_TOKENS.WHITE};box-shadow:0 1px 4px rgba(0,0,0,.35)"></div>`
}

// 점은 그대로 18px이고 누르는 영역만 44px이다 (.pin)
function pinButton(m) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'pin'
  button.setAttribute('aria-label', m.label || '경보 상세 보기')
  button.innerHTML = dot(m.type)
  if (m.caption) button.append(captionOf(m))
  button.addEventListener('click', () => emit('select-marker', m.alertId))
  return button
}

function captionOf(m) {
  const text = document.createElement('span')
  text.className = `caption caption-${m.type}`
  text.textContent = m.caption
  return text
}

// 이름표는 점의 오른쪽에 따로 붙여 점이 좌표의 가운데에 그대로 있게 한다
function captioned(m) {
  const box = document.createElement('div')
  box.className = 'captioned'
  box.innerHTML = dot(m.type)
  box.append(captionOf(m))
  return box
}

function markerContent(m) {
  if (m.alertId != null) return pinButton(m)
  return m.caption ? captioned(m) : dot(m.type)
}

function draw() {
  if (!map) return
  drawn.forEach((o) => o.setMap(null))
  drawn = []

  if (props.circleKm) {
    drawn.push(
      new kakao.maps.Circle({
        map,
        center: latLng(props.center),
        radius: props.circleKm * 1000,
        strokeWeight: 1,
        strokeColor: COLOR.me,
        strokeOpacity: 0.6,
        fillColor: COLOR.me,
        fillOpacity: 0.06,
      }),
    )
  }

  for (const z of props.zones) {
    const c = { lat: z.centerLat, lng: z.centerLng }
    const half = z.sizeM / 2
    const [fillColor, fillOpacity] = zoneFill(z.searcherCount)
    const selected = z.zoneId === props.selectedId
    const rect = new kakao.maps.Rectangle({
      map,
      bounds: new kakao.maps.LatLngBounds(
        latLng(offsetMeters(c, -half + 2, -half + 2)),
        latLng(offsetMeters(c, half - 2, half - 2)),
      ),
      strokeWeight: selected ? 3 : 1,
      strokeColor: selected ? COLOR.on : CANVAS_TOKENS.WHITE,
      strokeOpacity: 1,
      fillColor,
      fillOpacity,
      zIndex: selected ? 2 : 1,
    })
    kakao.maps.event.addListener(rect, 'click', () => emit('select-zone', z.zoneId))
    drawn.push(rect)
  }

  for (const m of props.markers) {
    drawn.push(
      new kakao.maps.CustomOverlay({
        map,
        position: latLng(m),
        content: markerContent(m),
        clickable: m.alertId != null, // 핀을 눌렀을 때 지도 클릭(pick)까지 일어나지 않게 한다
        zIndex: m.alertId == null ? 3 : 4,
      }),
    )
  }
}

onMounted(async () => {
  try {
    kakao = await loadKakaoMap()
  } catch {
    failed.value = true
    return
  }
  if (!el.value) return
  map = new kakao.maps.Map(el.value, { center: latLng(props.center), level: props.level })
  kakao.maps.event.addListener(map, 'click', (e) =>
    emit('pick', { lat: e.latLng.getLat(), lng: e.latLng.getLng() }),
  )
  draw()
  ready.value = true
  emit('ready', { map, kakao })
})

watch(
  () => [props.center, props.circleKm, props.markers, props.zones, props.selectedId],
  () => draw(),
  { deep: true },
)
watch(
  [() => props.center?.lat, () => props.center?.lng, () => props.level],
  ([lat, lng, level], [prevLat, prevLng, prevLevel]) => {
    if (!map || lat == null || lng == null) return
    if (lat === prevLat && lng === prevLng && level === prevLevel) return
    map.setLevel(level)
    map.setCenter(latLng({ lat, lng }))
  },
)

onBeforeUnmount(() => {
  drawn.forEach((o) => o.setMap(null))
  map = null
})
</script>

<template>
  <MapPlaceholder v-if="failed && $slots.default" :label="label">
    <slot />
  </MapPlaceholder>
  <MapPlaceholder v-else-if="failed" :height="height" :label="label || '지도'" />
  <div v-else class="wrap" :style="{ height: `${height}px` }">
    <div ref="el" class="map"></div>
    <!-- 지도 위 레이어 자리. 기본 slot은 지도를 못 불러올 때 대체 화면으로만 쓴다 -->
    <slot name="layers" />
    <div v-if="!ready" class="loading"><AppSpinner :size="32" label="지도를 불러오는 중" /></div>
    <span v-if="label" class="label">{{ label }}</span>
  </div>
</template>

<style scoped>
.wrap {
  position: relative;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--map-bg);
}
.loading {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: grid;
  place-items: center;
  pointer-events: none;
}
.map {
  width: 100%;
  height: 100%;
}
.map :deep(.pin) {
  position: relative;
  display: grid;
  place-items: center;
  width: var(--tap);
  height: var(--tap);
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  cursor: pointer;
}
.map :deep(.pin:focus-visible) {
  outline: 2px solid var(--on);
  outline-offset: -6px;
}
.map :deep(.captioned) {
  position: relative;
}
.map :deep(.caption) {
  position: absolute;
  left: calc(100% + 4px);
  top: 50%;
  transform: translateY(-50%);
  padding: 2px 10px;
  border-radius: 99px;
  background: var(--on);
  color: var(--on-fg);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}
.map :deep(.pin .caption) {
  left: calc(100% - 8px);
}
.map :deep(.caption-seen) {
  background: var(--accent);
  color: var(--kakao-ink);
}
.label {
  position: absolute;
  left: 8px;
  top: 8px;
  z-index: 2;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--map-label-bg);
  color: var(--ink);
  font-size: 12px;
  font-weight: 600;
  pointer-events: none;
}
</style>
