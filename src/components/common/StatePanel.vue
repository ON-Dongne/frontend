<script setup>
import { computed } from 'vue'
import AppSpinner from './AppSpinner.vue'

const props = defineProps({
  variant: {
    type: String,
    default: 'empty',
    validator: (v) => ['loading', 'error', 'empty', 'notice'].includes(v),
  },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  headingTag: { type: String, default: 'h2' },
  role: { type: String, default: undefined },
})

const computedRole = computed(() => {
  if (props.role) return props.role
  if (props.variant === 'error') return 'alert'
  if (props.variant === 'loading' || props.variant === 'notice') return 'status'
  return undefined
})
</script>

<template>
  <section class="state-panel" :class="variant" :role="computedRole">
    <AppSpinner v-if="variant === 'loading'" class="state-spinner" />
    <component :is="headingTag" class="state-title">{{ title }}</component>
    <p v-if="description" class="state-desc">{{ description }}</p>
    <div v-if="$slots.default" class="state-actions">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.state-panel {
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  padding: 20px 16px;
  margin: 10px 0;
  background: var(--card);
  color: var(--ink);
  text-align: center;
}
.state-panel.loading {
  display: grid;
  align-content: center;
  justify-items: center;
  min-height: 60dvh;
  border: 0;
  background: none;
}
.state-spinner {
  margin-bottom: 16px;
}
.state-panel.error {
  border-color: var(--alert-red);
  background: var(--alert-red-bg);
}
.state-panel.notice {
  background: var(--onbg);
  border-color: var(--line);
}
.state-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--ink);
}
.state-panel.error .state-title {
  color: var(--danger);
}
.state-panel.notice .state-title {
  color: var(--on-ink);
}
.state-desc {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--mute);
}
.state-actions {
  margin-top: 12px;
}
</style>
