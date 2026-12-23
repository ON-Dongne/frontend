<script setup>
// 버튼 안 글자. 기다리는 동안 점 3개로 바뀌고, 원래 글자는 자리만 남겨 버튼 너비가 변하지 않는다.
// 버튼에는 aria-busy를 함께 준다. text는 화면 낭독기가 읽는 글자
defineProps({
  loading: { type: Boolean, default: false },
  text: { type: String, required: true },
})
</script>

<template>
  <span class="loading-label">
    <span :class="{ hold: loading }"><slot /></span>
    <span v-if="loading" class="dots" aria-hidden="true"><i></i><i></i><i></i></span>
    <span v-if="loading" class="sr-only">{{ text }}</span>
  </span>
</template>

<style scoped>
.loading-label {
  position: relative;
  display: inline-grid;
  place-items: center;
}
.hold {
  visibility: hidden;
}
.dots {
  position: absolute;
  display: flex;
  gap: 5px;
}
.dots i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  animation: dot 1.2s ease-in-out infinite;
}
.dots i:nth-child(2) {
  animation-delay: 0.16s;
}
.dots i:nth-child(3) {
  animation-delay: 0.32s;
}
@keyframes dot {
  0%,
  60%,
  100% {
    opacity: 0.35;
    transform: none;
  }
  30% {
    opacity: 1;
    transform: translateY(-3px);
  }
}
</style>
