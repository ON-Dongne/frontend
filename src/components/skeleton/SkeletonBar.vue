<script setup>
// 내용이 들어올 자리. 너비는 px 숫자나 '60%' 같은 글자, 부모보다 넓어지지 않는다
defineProps({
  w: { type: [Number, String], default: '100%' },
  h: { type: Number, default: 16 },
  r: { type: Number, default: 6 },
})
</script>

<template>
  <span
    class="skeleton"
    :style="{
      width: typeof w === 'number' ? `${w}px` : w,
      height: `${h}px`,
      borderRadius: `${r}px`,
    }"
    aria-hidden="true"
  ></span>
</template>

<style scoped>
.skeleton {
  display: block;
  flex: none;
  max-width: 100%;
  background: var(--skeleton);
  animation: pulse 1.4s ease-in-out infinite alternate;
}
@keyframes pulse {
  to {
    opacity: 0.45;
  }
}
</style>
