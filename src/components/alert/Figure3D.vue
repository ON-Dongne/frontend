<script setup>
// 참고용 착의 모델 (001 FR-016, 헌법 II). 착의로 옷 색·키·체형만 바꾼 마네킹이다.
// 얼굴(눈·코·입·피부 질감)과 머리카락은 만들지 않는다. 앞·옆·뒤 버튼과 드래그로 돌린다.
// three는 이 화면에서만 불러온다. WebGL이 없으면 그림으로 대신한다.
// 나이에 맞는 연령 몸에 착의 종류대로 의상 파츠를 조립한 마네킹(GLB)으로 그리고, 버튼 없이 계속 제자리걸음한다.
// 모형을 받지 못하면 도형 인형으로 그린다 (006).
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { figureSpec, AGE_GROUPS } from '@/utils/appearance3d'
import { loadOutfit, createOutfit, disposeOutfit } from './mannequin'

const props = defineProps({
  appearance: { type: Object, default: null },
  // missingPerson.age. 0세와 null(미상)을 구분한다 (006 FR-015)
  age: { type: Number, default: null },
})

const el = ref(null)
const spec = computed(() => figureSpec(props.appearance, props.age))
// loading: 마네킹 준비 중(무대 비움) / mannequin / shapes: 도형 인형 / svg: WebGL 없음
const status = ref('loading')
const failed = computed(() => status.value === 'svg')
const bodyUnknown = computed(() => !props.appearance?.bodyType?.level)
const ageUnknown = computed(() => spec.value.ageUnknown)

const VIEWS = [
  { key: 'front', label: '앞', angle: 0 },
  { key: 'side', label: '옆', angle: Math.PI / 2 },
  { key: 'back', label: '뒤', angle: Math.PI },
]
const view = ref('front') // 드래그로 돌리면 null

let THREE = null
let scene = null
let figure = null
let figureIsMannequin = false
let mixer = null
let seq = 0 // 그리기 순번. 늦게 끝난 모형 준비가 다른 착의나 떠난 화면을 덮어쓰지 않게 한다
let stop = () => {}
let turnTo = () => {}
let frameTo = () => {}
let requestRender = () => {}
let startLoop = () => {}
let stopLoop = () => {}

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
  stopLoop()
  if (mixer) {
    mixer.stopAllAction()
    mixer.uncacheRoot(figure)
    mixer = null
  }
  if (!figure) return
  if (figureIsMannequin) {
    disposeOutfit(figure)
  } else {
    figure.traverse((o) => {
      o.geometry?.dispose()
      o.material?.dispose()
    })
  }
  scene.remove(figure)
  figure = null
}

// 모형 꼭대기 높이(m). 연령 기준 키 × 배율에 모자를 더한다. 화면 맞춤에만 쓰고 표시하지 않는다
function topOf(s, isMannequin) {
  if (!isMannequin) return 1.75 * s.height
  return (AGE_GROUPS[s.ageGroup].baseCm / 100) * s.modelScale + (s.outfit.hat ? 0.1 : 0)
}

function place(next, isMannequin, clip, s) {
  figure = next
  figureIsMannequin = isMannequin
  status.value = isMannequin ? 'mannequin' : 'shapes'
  scene.add(figure)
  frameTo(topOf(s, isMannequin))
  if (clip) {
    // 버튼 없이 계속 걷는다. 움직임 줄이기 설정은 보지 않는다 (006 FR-020)
    mixer = new THREE.AnimationMixer(figure)
    mixer.clipAction(clip).play()
    startLoop()
  } else {
    requestRender()
  }
}

async function redraw() {
  if (!scene) return
  const mine = ++seq
  const s = spec.value
  disposeFigure()
  status.value = 'loading'
  requestRender() // 이전 인형을 지운 빈 무대
  let built = null
  try {
    const loaded = await loadOutfit(s)
    if (mine !== seq || !scene) return
    built = createOutfit(THREE, loaded, s)
  } catch {
    // 몸이나 파츠 하나라도 받지 못하거나 뼈대가 맞지 않으면 도형 인형으로 대신한다
  }
  if (mine !== seq || !scene) return
  if (built) place(built.group, true, built.clip, s)
  else place(buildFigure(s), false, null, s)
}

onMounted(async () => {
  let OrbitControls
  try {
    ;[THREE, { OrbitControls }] = await Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js'),
    ])
  } catch {
    status.value = 'svg'
    return
  }
  const box = el.value
  if (!box) return

  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  } catch {
    status.value = 'svg'
    return
  }
  // 고해상도 휴대전화의 발열·배터리를 줄이려고 선명도 상한을 1.5로 둔다 (006 FR-013)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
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

  const FOV = 30
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 30)
  let distance = 3.8
  let eye = 1.1

  let renders = 0
  const draw = () => {
    renderer.render(scene, camera)
    renders++
  }

  // 걷는 중이고 보일 때만 초당 30프레임으로 다시 그린다 (006 FR-013, FR-023)
  const STEP = 1 / 30
  let walkVisible = !document.hidden
  let inView = true
  let loop = 0
  let last = 0
  let acc = 0
  const tick = (t) => {
    loop = 0
    if (!scene || !mixer || !walkVisible) return
    loop = requestAnimationFrame(tick)
    if (last) acc += (t - last) / 1000
    last = t
    if (acc < STEP - 0.004) return
    mixer.update(Math.min(acc, 0.1)) // 숨김 뒤 돌아올 때 동작이 튀지 않게 묶는다
    acc = 0
    draw()
  }
  startLoop = () => {
    if (loop || !scene || !mixer || !walkVisible) return
    last = 0
    acc = STEP
    loop = requestAnimationFrame(tick)
  }
  stopLoop = () => {
    if (loop) cancelAnimationFrame(loop)
    loop = 0
  }
  const updateVisible = () => {
    walkVisible = !document.hidden && inView
    if (walkVisible) startLoop()
    else stopLoop()
  }
  document.addEventListener('visibilitychange', updateVisible)
  const io = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    updateVisible()
  })
  io.observe(box)

  // 정지 화면(도형 인형·걷지 않는 마네킹)은 매 프레임 다시 그리지 않고 시점·크기·모델 변경 시에만 1회 렌더링한다
  let frame = 0
  requestRender = () => {
    if (frame || !scene || loop) return
    frame = requestAnimationFrame(() => {
      frame = 0
      if (scene) draw()
    })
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
    camera.position.set(Math.sin(angle) * distance, eye, Math.cos(angle) * distance)
    controls.update()
    requestRender()
  }
  // 모형 높이에 맞춰 무대를 꽉 채우고, 아래 안내 문구에 발이 가리지 않게 모형을 조금 위로 올린다 (006 FR-031)
  frameTo = (top) => {
    const h = top * 1.16
    const angle = Math.atan2(camera.position.x, camera.position.z)
    distance = h / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    controls.target.set(0, top * 0.5, 0)
    eye = top * 0.52
    shadow.scale.setScalar(Math.max(top / 1.7, 0.6))
    turnTo(angle)
  }
  turnTo(VIEWS.find((v) => v.key === view.value)?.angle ?? 0)

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = box
    if (!w || !h) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    if (scene && figure) draw()
    else requestRender()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(box)
  resize()

  // 개발 모드에서만 재현용으로 표시 상태와 그리기 자원 수를 내놓는다 (006 research 8)
  const devHook = import.meta.env.DEV
    ? {
        get mode() {
          return status.value
        },
        get figure() {
          return figure
        },
        get ageGroup() {
          return spec.value.ageGroup
        },
        get outfit() {
          return spec.value.outfit
        },
        get walking() {
          return !!mixer
        },
        get visible() {
          return walkVisible
        },
        get mixerTime() {
          return mixer?.time ?? null
        },
        get renders() {
          return renders
        },
        info: renderer.info,
      }
    : null
  if (devHook) window.__figure3d = devHook

  redraw()

  stop = () => {
    seq++ // 진행 중인 모형 준비 결과를 버린다
    if (frame) {
      cancelAnimationFrame(frame)
      frame = 0
    }
    requestRender = () => {}
    stopLoop()
    startLoop = () => {}
    document.removeEventListener('visibilitychange', updateVisible)
    io.disconnect()
    ro.disconnect()
    controls.dispose()
    disposeFigure()
    shadow.geometry.dispose()
    shadow.material.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    renderer.domElement.remove()
    scene = null
    if (devHook && window.__figure3d === devHook) delete window.__figure3d
  }
})

watch(spec, redraw)
onBeforeUnmount(() => stop())
</script>

<template>
  <div class="figure">
    <div class="badges">
      <span class="badge ref">참고용 착의 모델 <span class="keep">(얼굴 비재현)</span></span>
      <span v-if="bodyUnknown || ageUnknown" class="unknowns">
        <span v-if="bodyUnknown" class="badge">체형 미상</span>
        <span v-if="ageUnknown" class="badge">연령 미상</span>
      </span>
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
      <template v-if="status === 'loading'">모형을 불러오는 중이에요</template>
      <template v-else>
        <template v-if="!failed">드래그하면 돌아가요 · </template>문자에 없는 부분은 회색이에요
      </template>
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
.unknowns {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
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
  /* 모형은 가운데라 양 모서리의 배지·버튼과 겹치지 않는다. 아래 안내 문구에는 발이 가리지 않게 비운다 */
  inset: 52px 0 30px;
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
