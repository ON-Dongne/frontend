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
  border-radius: 999px;
  background: var(--card);
  font-weight: 700;
  cursor: pointer;
}
.range button.a {
  border-color: var(--on);
  background: var(--on);
  color: var(--on-fg);
}
.range button:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
</style>
