<script setup>
import { computed } from 'vue'

const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  headingTag: { type: String, default: 'h1' },
  backTo: { type: [String, Object], default: null },
  showBack: { type: Boolean, default: false },
})
const emit = defineEmits(['back'])

const hasBack = computed(() => Boolean(props.backTo) || props.showBack)
</script>

<template>
  <header class="page-header" :class="{ 'has-back': hasBack }">
    <RouterLink v-if="backTo" :to="backTo" class="back-control">← 뒤로</RouterLink>
    <button
      v-else-if="showBack"
      type="button"
      class="back-control"
      @click="emit('back')"
    >
      ← 뒤로
    </button>

    <div class="heading-group" :class="{ centered: hasBack }">
      <component :is="headingTag" class="page-title">{{ title }}</component>
      <p v-if="subtitle" class="page-subtitle">{{ subtitle }}</p>
    </div>

    <div class="right-slot">
      <slot name="right" />
    </div>
  </header>
</template>

<style scoped>
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: var(--tap);
  margin-bottom: 14px;
}
.page-header.has-back {
  display: grid;
  grid-template-columns: minmax(var(--tap), auto) minmax(0, 1fr) minmax(var(--tap), auto);
  align-items: center;
}
.back-control {
  min-width: var(--tap);
  min-height: var(--tap);
  padding: 0 4px;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-size: 14px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
}
.back-control:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
  border-radius: 8px;
}
.heading-group {
  min-width: 0;
}
.heading-group.centered {
  text-align: center;
}
.page-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.page-subtitle {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--mute);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.right-slot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex-shrink: 0;
}
</style>
