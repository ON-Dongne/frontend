<script setup>
// 3D 인상착의 (AI-02). APPEARANCES로 옷 색·키·체형을 바꾼 단순 인형. 드래그로 돌린다.
// three는 이 화면에서만 불러온다. WebGL이 없으면 그림으로 대신한다.
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { figureSpec, SKIN } from '@/utils/appearance3d'

const props = defineProps({
  appearance: { type: Object, default: null },
})

const el = ref(null)
const failed = ref(false)
const extracted = computed(() => props.appearance?.extractStatus === 'SUCCESS')

let THREE = null
let scene = null
let figure = null
let stop = () => {}

function buildFigure(spec) {
  const g = new THREE.Group()
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.8 })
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
      add(new THREE.CylinderGeometry(legR * 0.85, legR * 0.8, 0.5), SKIN, x, 0.25)
    } else if (spec.bottom.skirt) {
      add(new THREE.CylinderGeometry(legR * 0.85, legR * 0.8, 0.8), SKIN, x, 0.4)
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
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.38), mat(SKIN))
      lower.position.y = -0.2 - 0.19
      arm.add(lower)
    }
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), mat(SKIN))
    hand.position.y = -0.62
    arm.add(hand)
    g.add(arm)
  }

  // 목·머리
  add(new THREE.CylinderGeometry(0.05, 0.055, 0.08), SKIN, 0, 1.44)
  add(new THREE.SphereGeometry(0.125, 24, 24), SKIN, 0, 1.58)
  add(
    new THREE.SphereGeometry(0.128, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.2),
    '#2b2420',
    0,
    1.6,
    -0.01,
  )

  if (spec.glasses) {
    for (const x of [-0.045, 0.045]) {
      add(new THREE.TorusGeometry(0.032, 0.007, 8, 20), '#111111', x, 1.585, 0.118)
    }
    add(new THREE.BoxGeometry(0.03, 0.006, 0.006), '#111111', 0, 1.59, 0.12)
  }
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
  figure = buildFigure(figureSpec(props.appearance))
  scene.add(figure)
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
  camera.position.set(0, 1.1, 4.2)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.set(0, 0.85, 0)
  controls.enableZoom = false
  controls.enablePan = false
  controls.minPolarAngle = Math.PI / 3
  controls.maxPolarAngle = Math.PI / 1.9
  controls.autoRotate = true
  controls.autoRotateSpeed = 1.5
  controls.addEventListener('start', () => (controls.autoRotate = false))

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = box
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(box)
  resize()

  redraw()

  let frame = 0
  const loop = () => {
    controls.update()
    renderer.render(scene, camera)
    frame = requestAnimationFrame(loop)
  }
  loop()

  stop = () => {
    cancelAnimationFrame(frame)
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

watch(() => props.appearance, redraw, { deep: true })
onBeforeUnmount(() => stop())
</script>

<template>
  <div class="figure">
    <small>{{
      extracted ? '3D 인상착의 · 드래그해서 돌려보세요' : '정보가 부족해 기본 모델이에요'
    }}</small>
    <div v-if="!failed" ref="el" class="stage"></div>
    <svg v-else viewBox="0 0 60 120" aria-hidden="true">
      <circle cx="30" cy="14" r="10" fill="#e0b48f" />
      <rect x="16" y="28" width="28" height="38" rx="6" fill="#8a8d93" />
      <rect x="18" y="66" width="10" height="44" rx="4" fill="#24262b" />
      <rect x="32" y="66" width="10" height="44" rx="4" fill="#24262b" />
    </svg>
  </div>
</template>

<style scoped>
.figure {
  position: relative;
  height: 260px;
  border-radius: var(--radius-lg);
  background: light-dark(#eef0f3, #23262c);
  display: grid;
  place-items: center;
  overflow: hidden;
}
.figure small {
  position: absolute;
  left: 10px;
  top: 8px;
  z-index: 1;
  font-size: 12px;
  color: var(--mute);
  pointer-events: none;
}
.stage {
  position: absolute;
  inset: 0;
  touch-action: pan-y;
  cursor: grab;
}
.figure svg {
  height: 70%;
}
</style>
