<script setup>
// 참고용 착의 모델 (001 FR-016, 헌법 II). 착의로 옷 색·키·체형만 바꾼 마네킹이다.
// 얼굴(눈·코·입·피부 질감)과 머리카락은 만들지 않는다. 앞·옆·뒤 버튼과 드래그로 돌린다.
// three는 이 화면에서만 불러온다. WebGL이 없으면 그림으로 대신한다.
// 나이에 맞는 연령 몸에 착의 종류대로 의상 파츠를 조립한 마네킹(GLB)으로 그리고, 버튼 없이 계속 제자리걸음한다.
// 모형을 받지 못하면 도형 인형으로 그린다 (006).
// 상의·하의·신발이 하나도 없으면 모형을 접고 사진을 크게 보여 준다 (001 FR-016a)
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { figureSpec, AGE_GROUPS } from '@/utils/appearance3d'
import { loadOutfit, createOutfit, disposeOutfit } from './mannequin'
import AppSpinner from '@/components/common/AppSpinner.vue'
import PersonPhoto from '@/components/alert/PersonPhoto.vue'

const props = defineProps({
  appearance: { type: Object, default: null },
  // missingPerson.age. 0세와 null(미상)을 구분한다 (006 FR-015)
  age: { type: Number, default: null },
  photoUrl: { type: String, default: null },
  // 사진을 눌러 크게 볼 수 있는 화면(상세)에서만 켠다
  zoomable: { type: Boolean, default: false },
})
const emit = defineEmits(['open-photo'])

const photoBroken = ref(false)
watch(
  () => props.photoUrl,
  () => (photoBroken.value = false),
)
const canZoom = computed(() => props.zoomable && Boolean(props.photoUrl) && !photoBroken.value)

const el = ref(null)
const spec = computed(() => figureSpec(props.appearance, props.age))
// loading: 마네킹 준비 중(무대 비움) / mannequin / shapes: 도형 인형 / svg: WebGL 없음
const status = ref('loading')
const failed = computed(() => status.value === 'svg')
const bodyUnknown = computed(() => !props.appearance?.bodyType?.level)
const ageUnknown = computed(() => spec.value.ageUnknown)

// 착의 여섯 항목(키·체형·상의·하의·신발·특징)을 모형 옆 글로 보여 준다 (001 FR-010, FR-016)
const PENDING_NOTE = { PENDING: '정리하고 있어요', FAILED: '원문을 봐 주세요' }
const garments = computed(() => {
  const a = props.appearance
  const missing = PENDING_NOTE[a?.extractStatus] ?? '문자에 없어요'
  return [
    ['상의', a?.top?.text],
    ['하의', a?.bottom?.text],
    ['신발', a?.shoes?.text],
  ].map(([name, text]) => ({ name, text: text || missing, known: Boolean(text) }))
})
const noOutfit = computed(() => garments.value.every((g) => !g.known))
const noOutfitNote = computed(
  () =>
    ({
      PENDING: ['옷차림을 정리하고 있어요.', '먼저 아래 경보 원문을 봐 주세요.'],
      FAILED: ['옷차림을 읽지 못했어요.', '아래 경보 원문을 봐 주세요.'],
    })[props.appearance?.extractStatus] ?? [
      '경보에 옷차림이 없어요.',
      props.photoUrl ? '사진과 아래 내용을 봐 주세요.' : '아래 내용을 봐 주세요.',
    ],
)
// 접혀 있는 동안에는 모형 파일을 받지 않는다
const modelOpen = ref(false)
const showModel = computed(() => !noOutfit.value || modelOpen.value)
const heightText = computed(() => props.appearance?.heightCm && `${props.appearance.heightCm}cm`)
// 세 단계에 맞지 않아도 원문 표현을 그대로 쓴다 (001 clarify Q5)
const bodyText = computed(() => {
  const text = props.appearance?.bodyType?.text
  return text && (text.includes('체형') ? text : `${text} 체형`)
})
const features = computed(() => props.appearance?.features || '')
// 사진 아래 좁은 칸에는 짧은 특징만 두고, 길면 모형 아래에 한 줄로 쓴다
const shortFeatures = computed(() => (features.value.length <= 8 ? features.value : ''))
const rows = computed(() =>
  noOutfit.value
    ? [
        ['키', heightText.value],
        ['체형', bodyText.value],
        ['특징', features.value],
      ].filter(([, v]) => v)
    : shortFeatures.value || !features.value
      ? []
      : [['특징', features.value]],
)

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

let starting = 0 // 불러오는 사이에 접었다 다시 펼치면 앞의 것을 버린다
async function start() {
  const mine = ++starting
  let OrbitControls
  try {
    ;[THREE, { OrbitControls }] = await Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js'),
    ])
  } catch {
    if (mine === starting) status.value = 'svg'
    return
  }
  const box = el.value
  if (mine !== starting || !box) return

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
}

function halt() {
  starting++
  stop()
  stop = () => {}
  status.value = 'loading'
}

watch(spec, redraw)
watch(showModel, (show) => (show ? start() : halt()), { flush: 'post' })
onMounted(() => showModel.value && start())
onBeforeUnmount(halt)
</script>

<template>
  <div>
    <!-- 다크 모드에서도 검정·남색 옷이 배경에 묻히지 않게 밝은 색을 쓴다. 옷 정보가 없으면 사진과 펼친 모형 칸만 밝다 -->
    <div class="figure" :class="noOutfit ? 'compact' : 'light-area'">
      <div class="left">
        <component
          :is="canZoom ? 'button' : 'div'"
          :type="canZoom ? 'button' : undefined"
          class="photo-box"
          @click="canZoom && emit('open-photo')"
        >
          <PersonPhoto
            class="photo light-area"
            :class="{ blank: !photoUrl || photoBroken }"
            :url="photoUrl"
            @broken="photoBroken = true"
          />
          <span v-if="!noOutfit || !photoUrl" class="cap">{{
            photoUrl ? '경보에 실린 사진' : '사진 없음'
          }}</span>
          <span v-if="canZoom" class="zoom">크게 보기</span>
        </component>
        <template v-if="!noOutfit">
          <b v-if="heightText">{{ heightText }}</b>
          <b v-if="bodyText">{{ bodyText }}</b>
          <b v-if="shortFeatures">{{ shortFeatures }}</b>
        </template>
      </div>

      <div v-if="noOutfit" class="no-outfit">
        <p>
          <b>{{ noOutfitNote[0] }}</b>
          <span>{{ noOutfitNote[1] }}</span>
        </p>
        <button type="button" :aria-expanded="modelOpen" @click="modelOpen = !modelOpen">
          {{ modelOpen ? '모형 접기' : '모형 보기' }}
        </button>
      </div>

      <div v-if="showModel" class="model light-area">
        <div v-if="!failed" ref="el" class="stage"></div>
        <svg v-else viewBox="0 0 60 120" aria-hidden="true">
          <circle cx="30" cy="14" r="10" :fill="spec.body" />
          <rect x="16" y="28" width="28" height="38" rx="6" :fill="spec.top.color" />
          <rect x="18" y="66" width="10" height="40" rx="4" :fill="spec.bottom.color" />
          <rect x="32" y="66" width="10" height="40" rx="4" :fill="spec.bottom.color" />
          <rect x="16" y="106" width="12" height="6" rx="2" :fill="spec.shoes" />
          <rect x="32" y="106" width="12" height="6" rx="2" :fill="spec.shoes" />
        </svg>
        <AppSpinner v-if="status === 'loading'" :size="32" label="모형을 불러오는 중이에요" />
      </div>

      <dl v-if="!noOutfit" class="labels">
        <div v-for="g in garments" :key="g.name" class="garment">
          <dt>{{ g.name }}</dt>
          <dd :class="{ unknown: !g.known }">{{ g.text }}</dd>
        </div>
      </dl>
    </div>

    <div v-if="showModel" class="under">
      <p class="ref">
        참고용 착의 모델 <span class="keep">(얼굴 비재현)</span>
        <span v-if="bodyUnknown || ageUnknown" class="unknowns">
          {{ [bodyUnknown && '체형 미상', ageUnknown && '연령 미상'].filter(Boolean).join(' · ') }}
        </span>
      </p>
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
    </div>

    <!-- 안내 글자 자리를 비워 두어 모형이 떠도 아래가 밀리지 않게 한다 -->
    <template v-if="showModel">
      <p v-if="status === 'loading'" class="hint" aria-hidden="true">&nbsp;</p>
      <p v-else class="hint">
        <template v-if="!failed">드래그하면 돌아가요 · </template>문자에 없는 부분은 회색이에요
      </p>
    </template>

    <dl v-if="rows.length" class="rows" :class="{ wide: noOutfit }">
      <template v-for="[name, text] in rows" :key="name">
        <dt>{{ name }}</dt>
        <dd>{{ text }}</dd>
      </template>
    </dl>
  </div>
</template>

<style scoped>
/* v3 A3: 사진과 키·체형은 왼쪽, 모형은 가운데, 옷 이름은 오른쪽 */
.figure {
  position: relative;
  display: flex;
  justify-content: space-between;
  gap: 8px;
  min-height: 346px;
  padding: 12px;
  border-radius: var(--radius-lg);
  background: var(--line);
  color: var(--ink);
  overflow: hidden;
}
.left {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 30%;
  font-size: 15px;
  overflow-wrap: anywhere;
  pointer-events: none;
}
.photo-box {
  display: grid;
  gap: 4px;
  width: 100%;
  margin-bottom: 4px;
  padding: 0;
  border: 0;
  background: none;
  text-align: left;
}
button.photo-box {
  pointer-events: auto;
  cursor: pointer;
}
button.photo-box:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.zoom {
  color: var(--brand);
  font-size: 14px;
  font-weight: 700;
}
.photo {
  width: 100%;
  aspect-ratio: 3 / 4;
}
.cap {
  color: var(--ink);
  font-size: 12px;
}
.model {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
}
.stage {
  position: absolute;
  inset: 0;
  touch-action: pan-y;
  cursor: grab;
}
.model svg {
  height: 80%;
}
.labels {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
  width: 29%;
  margin: 0;
  padding: 64px 0 4px;
  pointer-events: none;
}
.garment {
  position: relative;
}
/* 모형에서 이름으로 이어지는 선. 체형마다 끝점이 달라 짧게 둔다 */
.garment::before {
  content: '';
  position: absolute;
  right: calc(100% + 4px);
  top: 12px;
  width: 18px;
  height: 2px;
  background: var(--mute);
}
.garment dt,
.rows dt {
  color: var(--mute);
  font-size: 13px;
}
.garment dt {
  color: var(--ink);
  font-size: 12px;
}
.garment dd {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.garment .unknown {
  font-size: 13px;
  font-weight: 400;
}

/* 옷 정보가 없으면 사진을 화면 폭만큼 크게 두고 모형은 접는다 (v3 옷 정보 없음 가안) */
.compact {
  flex-direction: column;
  min-height: 0;
  padding: 0;
  background: none;
  border-radius: 0;
}
.compact .left {
  width: 100%;
}
.compact .photo-box {
  position: relative;
  margin: 0;
}
/* 얼굴이 잘리지 않게 사진을 통째로 보여 준다. 높이는 모형 자리와 같다 */
.compact .photo {
  aspect-ratio: auto;
  height: 346px;
  object-fit: contain;
  background: var(--line);
}
.compact .photo.blank {
  height: 160px;
}
.compact .cap {
  color: var(--mute);
}
.compact .zoom {
  position: absolute;
  right: 8px;
  bottom: 8px;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--on);
  color: var(--on-fg);
}
.compact .model {
  position: relative;
  inset: auto;
  height: 260px;
  border-radius: 12px;
  background: var(--line);
}
.no-outfit {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.no-outfit p {
  display: grid;
  gap: 2px;
  margin: 0;
}
.no-outfit b {
  font-size: 17px;
}
.no-outfit span {
  color: var(--mute);
  font-size: 15px;
}
.no-outfit button {
  flex: none;
  min-height: var(--tap);
  padding: 0 4px;
  border: 0;
  background: none;
  color: var(--brand);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}
.no-outfit button:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}

.under {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
}
.ref {
  margin: 0;
  color: var(--mute);
  font-size: 12px;
  line-height: 1.4;
  word-break: keep-all;
}
.keep {
  white-space: nowrap;
}
.unknowns {
  display: block;
}
.views {
  flex: none;
  display: flex;
  gap: 4px;
}
.views button {
  min-width: 46px;
  min-height: var(--tap);
  border: 0;
  border-radius: 10px;
  background: var(--bg);
  color: var(--ink);
  font-weight: 700;
  cursor: pointer;
}
.views button[aria-pressed='true'] {
  background: var(--on);
  color: var(--on-fg);
}
.views button:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.hint {
  margin: 4px 0 0;
  color: var(--mute);
  font-size: 12px;
}
.rows {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 6px 12px;
  margin: 12px 0 0;
}
.rows dd {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  overflow-wrap: anywhere;
}
/* 모형 대신 읽는 글이라 크게 둔다 */
.rows.wide {
  grid-template-columns: 82px minmax(0, 1fr);
}
.wide dt {
  font-size: 15px;
}
.wide dd {
  font-size: 17px;
}
</style>
