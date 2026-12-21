<script setup>
// 참고용 착의 모델 (001 FR-016, 헌법 II). 착의로 옷 색·키·체형만 바꾼 마네킹이다.
// 얼굴(눈·코·입·피부 질감)과 머리카락은 만들지 않는다. 앞·옆·뒤 버튼과 드래그로 돌린다.
// three는 이 화면에서만 불러온다. WebGL이 없으면 그림으로 대신한다.
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { figureSpec } from '@/utils/appearance3d'

const props = defineProps({
  appearance: { type: Object, default: null },
})

const el = ref(null)
const failed = ref(false)
const spec = computed(() => figureSpec(props.appearance))
const bodyUnknown = computed(() => !props.appearance?.bodyType?.level)

const VIEWS = [
  { key: 'front', label: '앞', angle: 0 },
  { key: 'side', label: '옆', angle: Math.PI / 2 },
  { key: 'back', label: '뒤', angle: Math.PI },
]
const view = ref('front') // 드래그로 돌리면 null

let THREE = null
let scene = null
let figure = null
let stop = () => {}
let turnTo = () => {}
let requestRender = () => {}

function show(v) {
  view.value = v.key
  turnTo(v.angle)
}

function buildFigure(spec) {
  const g = new THREE.Group()
  const mats = new Map()
  const mat = (color) => {
    let m = mats.get(color)
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.8 })
      mats.set(color, m)
    }
    return m
  }
  const add = (geo, color, x, y, z = 0) => {
    const m = new THREE.Mesh(geo, mat(color))
    m.position.set(x, y, z)
    g.add(m)
    return m
  }
  const w = spec.width
  const legX = 0.085 * w
  const legR = 0.065 * w

  // 다리 (0 ~ 0.8)
  for (const x of [-legX, legX]) {
    if (spec.bottom.shorts) {
      add(new THREE.CylinderGeometry(legR + 0.01, legR + 0.01, 0.3), spec.bottom.color, x, 0.65)
      add(new THREE.CylinderGeometry(legR * 0.85, legR * 0.8, 0.5), spec.body, x, 0.25)
    } else if (spec.bottom.skirt) {
      add(new THREE.CylinderGeometry(legR * 0.85, legR * 0.8, 0.8), spec.body, x, 0.4)
    } else {
      add(new THREE.CylinderGeometry(legR, legR * 0.9, 0.8), spec.bottom.color, x, 0.4)
    }
    add(new THREE.BoxGeometry(0.11, 0.07, 0.22), spec.shoes, x, 0.035, 0.035)
  }
  if (spec.bottom.skirt) {
    add(new THREE.CylinderGeometry(0.15 * w, 0.24 * w, 0.4, 24), spec.bottom.color, 0, 0.62)
  }

  // 몸통 (0.8 ~ 1.4). 겉옷이면 엉덩이까지 덮는다
  const torsoLen = spec.top.outer ? 0.42 : 0.32
  const torsoY = spec.top.outer ? 1.06 : 1.1
  add(new THREE.CapsuleGeometry(0.17 * w, torsoLen, 6, 16), spec.top.color, 0, torsoY)

  // 팔
  const armX = 0.17 * w + 0.045
  for (const [x, tilt] of [
    [-armX, -0.06],
    [armX, 0.06],
  ]) {
    const arm = new THREE.Group()
    arm.position.set(x, 1.36, 0)
    arm.rotation.z = tilt
    const sleeve = spec.top.shortSleeve ? 0.2 : 0.58
    const upper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.05, sleeve),
      mat(spec.top.color),
    )
    upper.position.y = -sleeve / 2
    arm.add(upper)
    if (spec.top.shortSleeve) {
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.38), mat(spec.body))
      lower.position.y = -0.2 - 0.19
      arm.add(lower)
    }
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), mat(spec.body))
    hand.position.y = -0.62
    arm.add(hand)
    g.add(arm)
  }

  // 목·머리
  add(new THREE.CylinderGeometry(0.05, 0.055, 0.08), spec.body, 0, 1.44)
  add(new THREE.SphereGeometry(0.125, 24, 24), spec.body, 0, 1.58)

  if (spec.hat) {
    add(new THREE.CylinderGeometry(0.135, 0.14, 0.08, 24), spec.hat, 0, 1.69)
    add(
      new THREE.CylinderGeometry(0.1, 0.1, 0.012, 24, 1, false, -Math.PI / 2, Math.PI),
      spec.hat,
      0,
      1.655,
      0.1,
    )
  }

  g.scale.setScalar(spec.height)
  return g
}

function disposeFigure() {
  if (!figure) return
  figure.traverse((o) => {
    o.geometry?.dispose()
    o.material?.dispose()
  })
  scene.remove(figure)
  figure = null
}

function redraw() {
  if (!scene) return
  disposeFigure()
  figure = buildFigure(spec.value)
  scene.add(figure)
  requestRender()
}

onMounted(async () => {
  let OrbitControls
  try {
    ;[THREE, { OrbitControls }] = await Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js'),
    ])
  } catch {
    failed.value = true
    return
  }
  const box = el.value
  if (!box) return

  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  } catch {
    failed.value = true
    return
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  box.append(renderer.domElement)

  scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 2.2))
  const sun = new THREE.DirectionalLight(0xffffff, 1.6)
  sun.position.set(2, 4, 3)
  scene.add(sun)

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.4, 32),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.12 }),
  )
  shadow.rotation.x = -Math.PI / 2
  scene.add(shadow)

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20)
  const DISTANCE = 3.8

  // 자동 회전이 없는 정지 화면에서 매 프레임 WebGL을 다시 그리지 않고 시점·크기·모델 변경 시에만 1회 렌더링한다
  let frame = 0
  const render = () => {
    frame = 0
    if (!scene) return
    renderer.render(scene, camera)
  }
  requestRender = () => {
    if (frame || !scene) return
    frame = requestAnimationFrame(render)
  }

  let dragging = false
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.set(0, 0.85, 0)
  controls.enableZoom = false
  controls.enablePan = false
  controls.minPolarAngle = Math.PI / 3
  controls.maxPolarAngle = Math.PI / 1.9
  controls.addEventListener('change', () => {
    if (dragging) view.value = null
    requestRender()
  })
  controls.addEventListener('start', () => (dragging = true))
  controls.addEventListener('end', () => (dragging = false))

  turnTo = (angle) => {
    camera.position.set(Math.sin(angle) * DISTANCE, 1.1, Math.cos(angle) * DISTANCE)
    controls.update()
    requestRender()
  }
  turnTo(VIEWS.find((v) => v.key === view.value)?.angle ?? 0)

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = box
    if (!w || !h) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    if (scene && figure) renderer.render(scene, camera)
    else requestRender()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(box)
  resize()

  redraw()

  stop = () => {
    if (frame) {
      cancelAnimationFrame(frame)
      frame = 0
    }
    requestRender = () => {}
    ro.disconnect()
    controls.dispose()
    disposeFigure()
    shadow.geometry.dispose()
    shadow.material.dispose()
    renderer.dispose()
    renderer.domElement.remove()
    scene = null
  }
})

watch(spec, redraw)
onBeforeUnmount(() => stop())
</script>

<template>
  <div class="figure">
    <div class="badges">
      <span class="badge ref">참고용 착의 모델 <span class="keep">(얼굴 비재현)</span></span>
      <span v-if="bodyUnknown" class="badge">체형 미상</span>
    </div>
    <div v-if="!failed" ref="el" class="stage"></div>
    <svg v-else viewBox="0 0 60 120" aria-hidden="true">
      <circle cx="30" cy="14" r="10" :fill="spec.body" />
      <rect x="16" y="28" width="28" height="38" rx="6" :fill="spec.top.color" />
      <rect x="18" y="66" width="10" height="40" rx="4" :fill="spec.bottom.color" />
      <rect x="32" y="66" width="10" height="40" rx="4" :fill="spec.bottom.color" />
      <rect x="16" y="106" width="12" height="6" rx="2" :fill="spec.shoes" />
      <rect x="32" y="106" width="12" height="6" rx="2" :fill="spec.shoes" />
    </svg>
    <div v-if="!failed" class="views" role="group" aria-label="보는 방향">
      <button
        v-for="v in VIEWS"
        :key="v.key"
        type="button"
        :aria-pressed="view === v.key"
        @click="show(v)"
      >
        {{ v.label }}
      </button>
    </div>
    <p class="hint">
      <template v-if="!failed">드래그하면 돌아가요 · </template>문자에 없는 부분은 회색이에요
    </p>
  </div>
</template>

<style scoped>
/* 스토리보드 v2 S-02: 배지는 왼쪽 위, 앞·옆·뒤 버튼은 오른쪽 위 */
.figure {
  position: relative;
  height: 320px;
  border-radius: var(--radius-lg);
  /* 다크 모드에서도 검정·남색 옷이 배경에 묻히지 않게 이 영역만 밝은 색을 쓴다 */
  color-scheme: light;
  background: var(--line);
  color: var(--ink);
  display: grid;
  place-items: center;
  overflow: hidden;
}
.badges {
  position: absolute;
  left: 8px;
  top: 8px;
  z-index: 1;
  /* 오른쪽 버튼 세 개와 겹치지 않게 줄을 바꾼다 */
  max-width: calc(100% - 3 * var(--tap) - 32px);
  display: grid;
  justify-items: start;
  gap: 4px;
  pointer-events: none;
}
.badge {
  padding: 3px 8px;
  border-radius: 8px;
  background: var(--card);
  color: var(--mute);
  font-size: 12px;
  line-height: 1.35;
  word-break: keep-all;
}
.ref {
  background: var(--ink);
  color: var(--card);
}
.keep {
  white-space: nowrap;
}
.stage {
  position: absolute;
  inset: 76px 0 36px; /* 위쪽 배지 및 버튼 줄과 아래 안내 문구가 모델을 가리지 않게 비운다 */
  touch-action: pan-y;
  cursor: grab;
}
.figure svg {
  height: 60%;
  margin-top: 30px;
}
.views {
  position: absolute;
  right: 8px;
  top: 8px;
  z-index: 1;
  display: flex;
  gap: 4px;
}
.views button {
  min-width: var(--tap);
  min-height: var(--tap);
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--mute);
  cursor: pointer;
}
.views button[aria-pressed='true'] {
  background: var(--ink);
  color: var(--card);
  font-weight: 700;
}
.views button:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.hint {
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: 6px;
  margin: 0 auto;
  width: fit-content;
  max-width: calc(100% - 16px);
  padding: 2px 10px;
  border-radius: 99px;
  background: var(--card);
  color: var(--ink);
  font-size: 12px;
  line-height: 1.4;
  text-align: center;
  pointer-events: none;
}
</style>
