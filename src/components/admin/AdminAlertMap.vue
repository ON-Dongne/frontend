<script setup>
// S-08 가운데 지도 (003 FR-023). 진행 중 경보 핀을 모두 올리고, TEST는 다른 색, 대략 위치(REGION)는 점선 원으로 그린다.
// 좌표를 모르는 경보(NONE)는 핀이 없다. 004 밀집도 레이어는 layers 슬롯으로 끼운다(map, kakao를 넘긴다).
// extraMarkers는 KakaoMap markers 형식 그대로(제보 핀 등) 넘긴다.
import { shallowRef, markRaw, computed, watch, onBeforeUnmount } from 'vue'
import KakaoMap from '@/components/common/KakaoMap.vue'
import { CANVAS_TOKENS } from '@/styles/canvasTokens'
import { PRECISION_TEXT, REGION_RADIUS_M } from '@/utils/coordPrecision'

const props = defineProps({
  alerts: { type: Array, default: () => [] },
  selectedAlertId: { type: Number, default: null },
  center: { type: Object, required: true },
  extraMarkers: { type: Array, default: () => [] },
  height: { type: Number, default: 360 },
  label: { type: String, default: '' },
})
const emit = defineEmits(['select-alert', 'select-marker', 'ready'])

// 전체를 볼 때는 6단계, 경보를 고르거나 해제한 뒤에는 골목이 보이게 연다. 넓은 지도는 한 단계 더 가까이 본다 (008)
const near = window.innerWidth >= 1000 ? 3 : 4
const level = computed(() => (props.selectedAlertId == null && props.alerts.length ? 6 : near))

const ctx = shallowRef({ map: null, kakao: null })
let drawn = []

function pinHtml(alert) {
  // 고른 경보는 이름표에 TEST를 적으므로, 3~4명 발길과 같은 주황 대신 남색으로 둔다
  const selected = alert.alertId === props.selectedAlertId
  const color = alert.isTest && !selected ? CANVAS_TOKENS.GO : CANVAS_TOKENS.BRAND
  const size = selected ? 20 : 16
  const ring = CANVAS_TOKENS.WHITE
  return `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${color};border:3px solid ${ring};box-shadow:0 1px 4px rgba(0,0,0,.35)"></div>`
}

function pinButton(alert) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'pin'
  const kind = alert.isTest ? 'TEST 경보' : '수집 경보'
  const approx = alert.coordPrecision === 'REGION' ? ', 대략 위치' : ''
  button.setAttribute('aria-label', `${kind} #${alert.alertId}${approx}`)
  button.innerHTML = pinHtml(alert)
  if (alert.alertId === props.selectedAlertId) {
    const text = document.createElement('span')
    text.className = 'caption'
    const place = alert.coordPrecision === 'EXACT' ? '마지막 목격' : '대략 위치'
    text.textContent = alert.isTest ? `${place} · TEST` : place
    button.append(text)
  }
  button.addEventListener('click', () => emit('select-alert', alert.alertId))
  return button
}

function draw() {
  const { map, kakao } = ctx.value
  if (!map) return
  drawn.forEach((o) => o.setMap(null))
  drawn = []
  for (const a of props.alerts) {
    if (a.coordPrecision === 'NONE' || a.lastSeenLat == null || a.lastSeenLng == null) continue
    const position = new kakao.maps.LatLng(a.lastSeenLat, a.lastSeenLng)
    if (a.coordPrecision === 'REGION') {
      drawn.push(
        new kakao.maps.Circle({
          map,
          center: position,
          radius: REGION_RADIUS_M,
          strokeWeight: 2,
          strokeColor: a.isTest ? CANVAS_TOKENS.GO : CANVAS_TOKENS.BRAND,
          strokeOpacity: 0.8,
          strokeStyle: 'dash',
          fillColor: CANVAS_TOKENS.BRAND,
          fillOpacity: 0.04,
        }),
      )
    }
    drawn.push(
      new kakao.maps.CustomOverlay({
        map,
        position,
        content: pinButton(a),
        clickable: true,
        zIndex: a.alertId === props.selectedAlertId ? 6 : 5,
      }),
    )
  }
}

function onReady(next) {
  ctx.value = {
    map: next?.map ? markRaw(next.map) : null,
    kakao: next?.kakao ? markRaw(next.kakao) : null,
  }
  draw()
  emit('ready', ctx.value)
}

watch(() => [props.alerts, props.selectedAlertId], draw, { deep: true })

onBeforeUnmount(() => {
  drawn.forEach((o) => o.setMap(null))
  drawn = []
})
</script>

<template>
  <div class="admin-map">
    <KakaoMap
      :center="center"
      :level="level"
      :height="height"
      :markers="extraMarkers"
      :label="label"
      @ready="onReady"
      @select-marker="(id) => emit('select-marker', id)"
    >
      <template #layers>
        <slot name="layers" :map="ctx.map" :kakao="ctx.kakao" />
      </template>
      <slot />
    </KakaoMap>
    <ul v-if="alerts.length > 1" class="legend" aria-label="지도 범례">
      <li><i class="dot brand"></i>수집 경보</li>
      <li><i class="dot test"></i>TEST 경보</li>
      <li><i class="ring"></i>{{ PRECISION_TEXT.REGION }}</li>
      <li class="none">좌표 없는 경보는 핀 없음</li>
    </ul>
  </div>
</template>

<style scoped>
.admin-map {
  display: grid;
  gap: 6px;
}
.admin-map :deep(.pin) {
  position: relative;
  display: grid;
  place-items: center;
  width: var(--tap);
  height: var(--tap);
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 12px;
  color: var(--mute);
}
.legend li {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
.dot.brand {
  background: var(--brand);
}
.dot.test {
  background: var(--go);
}
.ring {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px dashed var(--brand);
}
</style>
