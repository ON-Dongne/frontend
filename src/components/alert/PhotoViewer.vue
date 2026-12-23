<script setup>
// 경보에 실린 사진을 화면 가득 본다 (001 FR-015a). 저장과 공유 단추는 두지 않는다.
// 열고 닫는 일은 쓰는 쪽이 맡는다. 경보가 해제되면 상세와 함께 사라진다.
import { ref, reactive, shallowRef, onMounted, onBeforeUnmount } from 'vue'
import { MIN_SCALE, RESET, moveBy, zoomAt } from '@/utils/pinchZoom'
import TestBadge from './TestBadge.vue'

defineProps({
  url: { type: String, required: true },
  title: { type: String, required: true },
  isTest: { type: Boolean, default: false },
  body: { type: String, default: '' },
  outfit: { type: String, default: '' },
})
const emit = defineEmits(['close'])

const TAP_SCALE = 2.5
const DOUBLE_TAP_MS = 300

const frame = ref(null)
const closeButton = ref(null)
const view = shallowRef(RESET)
const fingers = reactive(new Map())
let lastTap = 0
let moved = false
let opener = null

const box = () => ({ width: frame.value.clientWidth, height: frame.value.clientHeight })

function fromCenter(x, y) {
  const rect = frame.value.getBoundingClientRect()
  return { x: x - rect.left - rect.width / 2, y: y - rect.top - rect.height / 2 }
}

// 두 손가락의 가운데와 사이 거리
function pinch() {
  const [a, b] = [...fingers.values()]
  return {
    at: fromCenter((a.x + b.x) / 2, (a.y + b.y) / 2),
    gap: Math.hypot(a.x - b.x, a.y - b.y) || 1,
  }
}

function onDown(e) {
  if (fingers.size >= 2) return
  frame.value.setPointerCapture(e.pointerId)
  if (!fingers.size) moved = false
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
}

function onMove(e) {
  const from = fingers.get(e.pointerId)
  if (!from) return
  const to = { x: e.clientX, y: e.clientY }
  if (Math.hypot(to.x - from.x, to.y - from.y) > 3) moved = true
  if (fingers.size === 1) {
    view.value = moveBy(view.value, to.x - from.x, to.y - from.y, box())
    fingers.set(e.pointerId, to)
    return
  }
  const before = pinch()
  fingers.set(e.pointerId, to)
  const after = pinch()
  const zoomed = zoomAt(view.value, (view.value.scale * after.gap) / before.gap, before.at, box())
  view.value = moveBy(zoomed, after.at.x - before.at.x, after.at.y - before.at.y, box())
}

function onUp(e) {
  const alone = fingers.size === 1
  fingers.delete(e.pointerId)
  if (!alone || moved || e.type === 'pointercancel') return
  const now = e.timeStamp
  if (now - lastTap > DOUBLE_TAP_MS) {
    lastTap = now
    return
  }
  lastTap = 0
  view.value =
    view.value.scale > MIN_SCALE
      ? RESET
      : zoomAt(RESET, TAP_SCALE, fromCenter(e.clientX, e.clientY), box())
}

function onKeydown(e) {
  if (e.key === 'Escape') emit('close')
  // 누를 것이 닫기뿐이라 탭 키가 뒤 화면으로 빠지지 않게 한다
  if (e.key === 'Tab') {
    e.preventDefault()
    closeButton.value?.focus()
  }
}

onMounted(() => {
  opener = document.activeElement
  closeButton.value?.focus()
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  opener?.focus?.()
})
</script>

<template>
  <Teleport to="body">
    <section class="viewer" role="dialog" aria-modal="true" aria-label="사진 크게 보기">
      <header>
        <b>{{ title }}</b>
        <TestBadge v-if="isTest" />
        <!-- 아래 닫기와 같은 일을 한다. 화면 낭독기와 탭 키로는 닫기 하나만 고른다 -->
        <button type="button" class="x" tabindex="-1" aria-hidden="true" @click="emit('close')">
          ✕
        </button>
      </header>
      <div
        ref="frame"
        class="frame"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
      >
        <img
          :src="url"
          alt="경보에 실린 실종자 사진"
          draggable="false"
          :class="{ still: !fingers.size }"
          :style="{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }"
        />
      </div>
      <p class="tip">두 손가락으로 벌리면 더 커져요</p>
      <p v-if="body || outfit" class="looks">
        <span v-if="body">{{ body }}</span>
        <span v-if="outfit">{{ outfit }}</span>
      </p>
      <p class="tip">
        경보에 실린 사진이에요.<br />
        경보가 해제되면 사진도 볼 수 없어요
      </p>
      <button ref="closeButton" type="button" @click="emit('close')">닫기</button>
    </section>
  </Teleport>
</template>

<style scoped>
.viewer {
  position: fixed;
  inset: 0;
  z-index: var(--z-sheet);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: calc(14px + env(safe-area-inset-top, 0px)) 16px
    calc(20px + env(safe-area-inset-bottom, 0px));
  background: var(--photo-bg);
  color: var(--photo-ink);
  text-align: center;
  overflow-wrap: anywhere;
  overscroll-behavior: contain;
}
header,
.frame,
button {
  width: 100%;
  max-width: 448px;
}
header {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 36px;
  font-size: 16px;
  text-align: left;
}
.frame {
  flex: 1;
  min-height: 0;
  border-radius: var(--radius);
  overflow: hidden;
  touch-action: none;
}
img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  user-select: none;
  -webkit-user-drag: none;
}
.still {
  transition: transform 0.15s ease-out;
}
p {
  margin: 0;
}
.tip {
  color: var(--photo-sub);
  font-size: 14px;
}
.looks {
  font-size: 16px;
  font-weight: 700;
}
.looks span {
  display: block;
}
button {
  flex: none;
  min-height: 52px;
  border: 0;
  border-radius: var(--radius);
  background: var(--photo-ink);
  color: var(--photo-bg);
  font-weight: 700;
  cursor: pointer;
}
.x {
  width: var(--tap);
  min-height: var(--tap);
  margin-left: auto;
  background: none;
  color: var(--photo-ink);
  font-size: 20px;
}
button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
</style>
