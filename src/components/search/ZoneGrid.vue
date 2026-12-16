<script setup>
// 6x6 격자. 가운데 점이 실종 지점
defineProps({
  zones: { type: Array, required: true },
  selectedId: { type: Number, default: null },
})
defineEmits(['select'])

const CELL = 48
const fill = (n) => (n === 0 ? 'var(--card)' : n < 3 ? 'var(--go)' : 'var(--ok)')
</script>

<template>
  <svg viewBox="0 0 300 300" role="group" aria-label="수색 구역 지도">
    <rect
      v-for="z in zones"
      :key="z.zoneId"
      :x="6 + z.colIdx * CELL"
      :y="6 + z.rowIdx * CELL"
      width="44"
      height="44"
      rx="6"
      :style="{ fill: fill(z.searcherCount) }"
      :fill-opacity="z.searcherCount === 0 ? 1 : 0.75"
      :stroke="z.zoneId === selectedId ? 'var(--on)' : 'transparent'"
      stroke-width="3"
      role="button"
      tabindex="0"
      :aria-label="`${z.name} 구역, ${z.searcherCount}명`"
      class="zone"
      @click="$emit('select', z.zoneId)"
      @keydown.enter="$emit('select', z.zoneId)"
    />
    <circle cx="150" cy="150" r="9" fill="var(--on)" stroke="#fff" stroke-width="3" />
  </svg>
</template>

<style scoped>
.zone {
  cursor: pointer;
}
.zone:focus-visible {
  outline: none;
  stroke: var(--ink);
}
</style>
