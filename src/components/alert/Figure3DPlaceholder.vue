<script setup>
// 3D 인상착의 자리. Three.js 연동 시 이 컴포넌트만 교체한다.
// appearance: APPEARANCES (top, bottom, shoes ...)
defineProps({
  appearance: { type: Object, default: null },
})
</script>

<template>
  <div class="figure">
    <small>3D 인상착의 (준비 중)</small>
    <svg viewBox="0 0 60 120" aria-hidden="true">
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
  height: 230px;
  border-radius: var(--radius-lg);
  background: light-dark(#eef0f3, #23262c);
  display: grid;
  place-items: center;
}
.figure small {
  position: absolute;
  left: 10px;
  top: 8px;
  font-size: 12px;
  color: var(--mute);
}
.figure svg {
  height: 70%;
}
</style>
