<script setup>
// 모의 경보 표시 (FR-004). 실제 수집 경보와 섞이지 않게 카드·상세·발령 화면에 붙인다.
</script>

<template>
  <span class="test" aria-label="모의 경보">TEST</span>
</template>

<style scoped>
.test {
  display: inline-block;
  padding: 1px 6px;
  border: 1px solid var(--mute);
  border-radius: 6px;
  color: var(--mute);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.04em;
  line-height: 1.4;
  white-space: nowrap;
}
</style>
