<script setup>
// 홈의 알림 안내 (007 FR-002, FR-005). 켠 휴대폰에는 켠 직후에만 보인다
import { usePushAlerts } from '@/composables/usePushAlerts'
import AppButton from '@/components/common/AppButton.vue'
import PushOnNotice from './PushOnNotice.vue'

const { state, justOn, openSheet } = usePushAlerts()
</script>

<template>
  <PushOnNotice v-if="state === 'ON' && justOn" />
  <section v-else-if="state === 'OFF'" class="card-box">
    <h2>우리 동네에 경보가 뜨면<br />알려 드릴까요?</h2>
    <p>
      앱을 열지 않아도 알림으로 와요.<br />
      로그인은 안 해도 돼요.
    </p>
    <AppButton variant="on" @click="openSheet">알림 켜기</AppButton>
  </section>
</template>

<style scoped>
.card-box {
  margin-top: 16px;
  padding: 16px;
  border-radius: var(--radius-lg);
  background: var(--accent-soft);
  text-align: left;
}
h2 {
  margin: 0 0 8px;
  font-size: 20px;
  line-height: 1.4;
}
p {
  margin: 0;
  font-size: 15px;
}
</style>
