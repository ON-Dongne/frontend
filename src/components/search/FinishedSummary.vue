<script setup>
// 수색을 마친 직후의 안내 (002 FR-019)
import { durationText, metersText } from '@/utils/format'

defineProps({ summary: { type: Object, required: true } })
</script>

<template>
  <section class="done" role="status">
    <b>
      {{
        summary.distanceM > 0
          ? '고마워요. 지나온 길이 지도에 더해졌어요'
          : '고마워요. 수색 기록을 저장했어요'
      }}
    </b>
    <p>
      {{ metersText(summary.distanceM) }} · {{ durationText(summary.durationSeconds) }} · 위치
      기록은 꺼졌어요
    </p>
    <p>경보가 해제되면 이 기록도 지워요</p>
  </section>
</template>

<style scoped>
.done {
  margin-bottom: 12px;
  padding: 14px;
  border-radius: var(--radius);
  background: var(--okbg);
  font-size: 14px;
}
b {
  font-size: 15px;
}
p {
  margin: 2px 0 0;
}
</style>
