<script setup>
// 카카오 지도 자리. 연동 시 이 컴포넌트만 교체한다.
// slot을 넣으면 slot 크기를 따르고, 없으면 height를 쓴다.
import { useSlots } from 'vue'

defineProps({
  height: { type: Number, default: 200 },
  label: { type: String, default: '지도' },
})
const slots = useSlots()
</script>

<template>
  <div class="map" :style="slots.default ? null : { height: `${height}px` }">
    <span class="label">{{ label }}</span>
    <slot />
  </div>
</template>

<style scoped>
.map {
  position: relative;
  border-radius: var(--radius-lg);
  background: light-dark(#e4e4e4, #2a2c30);
  overflow: hidden;
}
.label {
  position: absolute;
  left: 10px;
  top: 8px;
  font-size: 12px;
  color: var(--mute);
}
.map :deep(svg) {
  display: block;
  width: 100%;
  height: auto;
}
</style>
