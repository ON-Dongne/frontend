<script setup>
// 공식 해제 버튼 자리 (003 FR-024). 해제는 005가 맡아서, 지금은 누르면 "준비 중" 안내만 보인다.
import { ref } from 'vue'

defineProps({ alertId: { type: Number, required: true } })

const shown = ref(false)
</script>

<template>
  <span class="release">
    <button type="button" class="btn" @click="shown = true">공식 해제</button>
    <small v-if="shown" role="status">준비 중입니다(005 경보 해제에서 연결).</small>
  </span>
</template>

<style scoped>
.release {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.btn {
  min-height: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
small {
  font-size: 12px;
  color: var(--mute);
}
</style>
