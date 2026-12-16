<script setup>
const model = defineModel({ type: Number, default: 2 })
const OPTIONS = [1, 2, 3, 5]
</script>

<template>
  <div class="range" role="radiogroup" aria-label="알림 반경">
    <button
      v-for="km in OPTIONS"
      :key="km"
      type="button"
      role="radio"
      :aria-checked="model === km"
      :class="{ a: model === km }"
      @click="model = km"
    >
      {{ km }}km
    </button>
  </div>
</template>

<style scoped>
.range {
  display: flex;
  gap: 6px;
  margin: 8px 0;
}
.range button {
  flex: 1;
  min-height: var(--tap);
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  cursor: pointer;
}
.range button.a {
  background: var(--ink);
  color: var(--bg);
  border-color: var(--ink);
}
</style>
