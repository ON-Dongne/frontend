<script setup>
import LoadingLabel from './LoadingLabel.vue'

// variant: ink | on | ghost | outline | danger | kakao. href가 있으면 링크(tel:112 등)
defineProps({
  variant: { type: String, default: 'ink' },
  href: { type: String, default: null },
  // 기다리는 동안 글자를 점 3개로 바꾼다. loadingText는 화면 낭독기용. 누르지 못하게 하는 disabled는 쓰는 쪽에서 준다
  loading: { type: Boolean, default: false },
  loadingText: { type: String, default: '처리하는 중' },
})
</script>

<template>
  <component
    :is="href ? 'a' : 'button'"
    :href="href"
    :type="href ? undefined : 'button'"
    class="btn"
    :class="variant"
    :aria-busy="loading || undefined"
  >
    <LoadingLabel v-if="loading" loading :text="loadingText"><slot /></LoadingLabel>
    <slot v-else />
  </component>
</template>

<style scoped>
.btn {
  display: grid;
  place-items: center;
  width: 100%;
  min-height: 50px;
  margin-top: 10px;
  border: 0;
  border-radius: var(--radius);
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
  background: var(--ink);
  color: var(--bg);
}
.btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.btn:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.on {
  background: var(--on);
  color: var(--on-fg);
}
.ghost {
  background: var(--bg);
  color: var(--ink);
}
.outline {
  border: 1.5px solid var(--brand);
  background: var(--card);
  color: var(--brand);
}
.danger {
  background: var(--danger);
  color: var(--on-fg);
}
.kakao {
  background: var(--kakao);
  color: var(--kakao-ink);
}
</style>
