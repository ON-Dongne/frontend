<script setup>
// 길 자료 출처 (008 FR-012). 카카오 로고는 지도 왼쪽 아래에 있어 오른쪽 아래에 둔다
defineProps({
  // 서버가 준 { text, url }. 길 자료를 그리지 않는 화면에서는 null
  attribution: { type: Object, default: null },
})
</script>

<template>
  <a
    v-if="attribution"
    class="attribution"
    :href="attribution.url"
    target="_blank"
    rel="noopener noreferrer"
  >
    {{ attribution.text }}
  </a>
</template>

<style scoped>
.attribution {
  position: absolute;
  right: 0;
  bottom: 0;
  z-index: 2;
  padding: 1px 6px;
  border-top-left-radius: 6px;
  background: var(--map-label-bg);
  color: var(--ink);
  font-size: 10px;
  line-height: 16px;
  text-decoration: none;
}
/* 보이는 크기는 작게 두고 누르는 자리만 넓힌다 */
.attribution::before {
  content: '';
  position: absolute;
  inset: -14px 0 0 -8px;
}
.attribution:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: -2px;
}
</style>
