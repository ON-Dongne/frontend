<script setup>
// 기본 원형 스피너. label은 화면 낭독기가 읽는 글자이고, 동작 줄이기를 켠 기기에서는 스피너 대신 보인다.
// 곁에 같은 뜻의 글자가 이미 있으면 label을 비운다.
defineProps({
  size: { type: Number, default: 40 },
  label: { type: String, default: '' },
})
</script>

<template>
  <span class="spinner" :role="label ? 'status' : undefined">
    <i
      class="ring"
      :style="{
        width: `${size}px`,
        height: `${size}px`,
        borderWidth: `${Math.max(2.5, size * 0.09)}px`,
      }"
      aria-hidden="true"
    ></i>
    <span v-if="label" class="label">{{ label }}</span>
  </span>
</template>

<style scoped>
.spinner {
  position: relative;
  display: inline-grid;
  place-items: center;
}
.ring {
  display: block;
  border-style: solid;
  border-color: var(--spinner-track);
  border-top-color: var(--brand);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
.label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
@keyframes spin {
  to {
    transform: rotate(1turn);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ring {
    display: none;
  }
  .label {
    position: static;
    width: auto;
    height: auto;
    clip-path: none;
    color: var(--mute);
    font-size: 13px;
  }
}
</style>
