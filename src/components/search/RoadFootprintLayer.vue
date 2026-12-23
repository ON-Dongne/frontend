<script setup>
// 안 간 길 점선, 길 밖의 연한 띠, 간 길, 내 길을 그린다 (008 contracts/frontend-components.md 2장).
// 여러 줄을 Polyline 하나로 묶는다. 겹치는 자리가 진해지지 않고 지도도 가볍다.
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { CANVAS_TOKENS } from '@/styles/canvasTokens'
import { joinOffRoadCells, joinPieces, metersFrom, splitTodo } from '@/utils/roadLines'

const props = defineProps({
  map: { type: Object, default: null },
  kakao: { type: Object, default: null },
  lines: { type: Array, default: () => [] },
  offRoadCells: { type: Array, default: () => [] },
  pieces: { type: Array, default: () => [] },
  // 진한 점선의 기준 { lat, lng, radiusM }. 없으면 모두 연하게 그린다
  near: { type: Object, default: null },
  // 본인 길 { lines, loose }. 수색 화면에서만 넘긴다
  myRoad: { type: Object, default: null },
  // 눈에 띄게 할 안 간 길 한 줄 [[위도, 경도], ...]
  picked: { type: Array, default: null },
})

const LEVELS = [1, 2, 3]
const WIDTH = { 1: 5, 2: 7, 3: 9 }
// 이 단계부터는 길이 촘촘해 점선을 숨긴다
const HIDE_TODO_FROM = 6
const NEAR_MOVE_M = 10

const level = ref(0)
const todoHidden = computed(() => level.value >= HIDE_TODO_FROM)
// 멀리 보면 짧은 길이 뭉쳐 보이지 않게 간 길을 가늘게 그린다
const lineScale = computed(() => (level.value < 5 ? 1 : level.value === 5 ? 0.7 : 0.45))
// 3단계에서 땅 위 약 24m
const stripWidth = computed(() => Math.min(96, Math.max(8, 24 * 2 ** (3 - level.value))))
const doneIds = computed(
  () => new Set([...props.lines, ...(props.myRoad?.lines ?? [])].map((line) => line.id)),
)
const doneKey = computed(() => [...doneIds.value].sort().join())

const todo = []
const strips = []
const walked = []
const mine = []
const halo = []

function wipe(shapes) {
  shapes.forEach((shape) => shape.setMap(null))
  shapes.length = 0
}

function stroke(paths, options) {
  if (!paths.length) return []
  const { maps } = props.kakao
  const path = paths.map((points) => {
    const line = points.map(([lat, lng]) => new maps.LatLng(lat, lng))
    return line.length === 1 ? [line[0], line[0]] : line
  })
  return [
    new maps.Polyline({ map: props.map, path, strokeOpacity: 1, strokeStyle: 'solid', ...options }),
  ]
}

const canDraw = () => Boolean(props.map && props.kakao?.maps)

function drawTodo(near) {
  wipe(todo)
  if (!canDraw() || todoHidden.value) return
  const split = splitTodo(props.pieces, doneIds.value, near, near?.radiusM ?? 0)
  const nearLines = joinPieces(split.near)
  todo.push(
    ...stroke(joinPieces(split.far), {
      strokeWeight: 2,
      strokeColor: CANVAS_TOKENS.ROAD_TODO_FAR,
      strokeStyle: 'shortdash',
      zIndex: 1,
    }),
    ...stroke(nearLines, { strokeWeight: 6, strokeColor: CANVAS_TOKENS.WHITE, zIndex: 1 }),
    ...stroke(nearLines, {
      strokeWeight: 3.5,
      strokeColor: CANVAS_TOKENS.ROAD_TODO,
      strokeStyle: 'shortdash',
      zIndex: 2,
    }),
  )
}

function drawWalked() {
  wipe(strips)
  wipe(walked)
  if (!canDraw()) return
  const stripLines = joinOffRoadCells(props.offRoadCells, props.lines)
  for (const n of LEVELS) {
    strips.push(
      ...stroke(stripLines[n], {
        strokeWeight: stripWidth.value,
        strokeColor: CANVAS_TOKENS[`DENSITY_${n}`],
        strokeOpacity: 0.42,
        zIndex: 2 + n,
      }),
    )
    const lines = joinPieces(props.lines.filter((line) => line.level === n))
    const width = WIDTH[n] * lineScale.value
    walked.push(
      ...stroke(lines, {
        strokeWeight: width + 2 + 3 * lineScale.value,
        strokeColor: CANVAS_TOKENS.WHITE,
        zIndex: 6,
      }),
      ...stroke(lines, {
        strokeWeight: width + 2 * lineScale.value,
        strokeColor: CANVAS_TOKENS[`DENSITY_${n}_EDGE`],
        zIndex: 6 + n,
      }),
      ...stroke(lines, {
        strokeWeight: width,
        strokeColor: CANVAS_TOKENS[`DENSITY_${n}`],
        zIndex: 9 + n,
      }),
    )
  }
}

function drawMine() {
  wipe(mine)
  if (!canDraw() || !props.myRoad) return
  const paths = [...joinPieces(props.myRoad.lines ?? []), ...(props.myRoad.loose ?? [])]
  mine.push(
    ...stroke(paths, { strokeWeight: 10, strokeColor: CANVAS_TOKENS.WHITE, zIndex: 13 }),
    ...stroke(paths, { strokeWeight: 6, strokeColor: CANVAS_TOKENS.ME, zIndex: 14 }),
  )
}

function drawPicked() {
  wipe(halo)
  if (!canDraw() || !props.picked) return
  halo.push(
    ...stroke([props.picked], {
      strokeWeight: 22,
      strokeColor: CANVAS_TOKENS.ROAD_TODO,
      strokeOpacity: 0.28,
      zIndex: 1,
    }),
    ...stroke([props.picked], {
      strokeWeight: 4.5,
      strokeColor: CANVAS_TOKENS.ROAD_TODO,
      strokeStyle: 'shortdash',
      zIndex: 2,
    }),
  )
}

// 걷는 동안 위치가 올 때마다 다시 그리지 않도록 10m 넘게 움직였을 때만 기준을 옮긴다
const nearAt = ref(null)
watch(
  () => props.near,
  (next) => {
    const now = nearAt.value
    const same = now && next && now.radiusM === next.radiusM && metersFrom(now, next) < NEAR_MOVE_M
    if (!same) nearAt.value = next
  },
  { immediate: true },
)

const readLevel = () => {
  level.value = props.map?.getLevel() ?? 0
}
let stopZoom = null
function listenZoom() {
  stopZoom?.()
  stopZoom = null
  readLevel()
  if (!canDraw()) return
  const { map } = props
  const { event } = props.kakao.maps
  event.addListener(map, 'zoom_changed', readLevel)
  stopZoom = () => event.removeListener(map, 'zoom_changed', readLevel)
}

// 지도와 SDK 객체는 깊게 보지 않는다. 선이 지도 내부를 바꿔 다시 그리기가 무한 반복된다
watch([() => props.map, () => props.kakao], listenZoom, { immediate: true })
watch(
  [() => props.map, () => props.kakao, () => props.pieces, doneKey, nearAt, todoHidden],
  () => drawTodo(nearAt.value),
  { immediate: true },
)
watch(
  [() => props.map, () => props.kakao, () => props.lines, () => props.offRoadCells, lineScale],
  drawWalked,
  { immediate: true },
)
watch(stripWidth, (strokeWeight) => strips.forEach((strip) => strip.setOptions({ strokeWeight })))
watch([() => props.map, () => props.kakao, () => props.myRoad], drawMine, { immediate: true })
watch([() => props.map, () => props.kakao, () => props.picked], drawPicked, { immediate: true })

onBeforeUnmount(() => {
  stopZoom?.()
  ;[todo, strips, walked, mine, halo].forEach(wipe)
})
</script>

<template>
  <span hidden></span>
</template>
