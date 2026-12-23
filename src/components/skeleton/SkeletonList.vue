<script setup>
// 관리자 목록이 들어올 자리
import SkeletonBar from './SkeletonBar.vue'

defineProps({
  rows: { type: Number, default: 3 },
  label: { type: String, default: '목록을 불러오는 중' },
})
</script>

<template>
  <div class="list" role="status">
    <span class="sr-only">{{ label }}</span>
    <div v-for="i in rows" :key="i" class="item">
      <SkeletonBar w="45%" :h="16" />
      <SkeletonBar w="85%" :h="13" />
      <SkeletonBar w="60%" :h="13" />
    </div>
  </div>
</template>

<style scoped>
.list {
  display: grid;
  gap: 10px;
}
.item {
  display: grid;
  gap: 8px;
  padding: 14px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
}
</style>
