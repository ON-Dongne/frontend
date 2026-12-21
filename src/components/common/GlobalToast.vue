<script setup>
import { useToastStore } from '@/stores/toast'

const toast = useToastStore()
</script>

<template>
  <div v-if="toast.visible" class="toast" :class="toast.tone" role="alert" aria-live="assertive">
    <span class="msg">{{ toast.message }}</span>
    <button type="button" class="close" aria-label="알림 닫기" @click="toast.dismiss">닫기</button>
  </div>
</template>

<style scoped>
.toast {
  position: fixed;
  top: max(12px, env(safe-area-inset-top, 0px));
  left: 50%;
  transform: translateX(-50%);
  width: calc(min(100vw, 480px) - 24px);
  min-height: var(--tap);
  z-index: var(--z-toast);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 14px;
  border-radius: var(--radius);
  background: var(--toast-bg);
  color: var(--toast-ink);
  font-size: 13px;
  box-shadow: var(--shadow-float);
}
.toast.error {
  background: var(--danger);
}
.msg {
  flex: 1;
}
.close {
  min-width: var(--tap);
  min-height: var(--tap);
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
</style>
