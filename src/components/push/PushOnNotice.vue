<script setup>
// 켠 직후의 안내 (007 FR-005). 화면을 떠나면 다시 보이지 않는다
import { onBeforeUnmount } from 'vue'
import { usePushAlerts } from '@/composables/usePushAlerts'

const { place, clearJustOn } = usePushAlerts()
onBeforeUnmount(clearJustOn)
</script>

<template>
  <section v-if="place" class="notice" role="status">
    <p class="done">알림을 켰어요</p>
    <h2>{{ place.short }} {{ place.radiusKm }}km 안에 경보가 뜨면<br />알려 드릴게요</h2>
    <p v-if="place.demoDevice" class="demo">
      시연 휴대폰으로 등록돼 있어<br />
      [TEST] 알림도 와요.
    </p>
    <p>
      같은 경보는 떴을 때와 해제됐을 때,<br />
      두 번만 보내요.<br />
      밤 9시부터 아침 7시까지는 소리 없이 와요.<br />
      끄는 곳은 마이예요.
    </p>
  </section>
</template>

<style scoped>
.notice {
  margin-top: 16px;
  padding: 16px;
  border-radius: var(--radius-lg);
  background: var(--okbg);
  text-align: left;
}
h2 {
  margin: 2px 0 8px;
  font-size: 19px;
  line-height: 1.4;
}
p {
  margin: 0;
  font-size: 15px;
}
.done,
.demo {
  color: var(--ok);
  font-weight: 700;
}
.demo {
  margin-bottom: 8px;
}
</style>
