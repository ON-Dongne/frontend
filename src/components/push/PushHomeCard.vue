<script setup>
// 홈의 알림 안내 (007 FR-002, FR-005, FR-018). 켠 휴대폰에는 켠 직후에만 보인다
import { usePushAlerts } from '@/composables/usePushAlerts'
import AppButton from '@/components/common/AppButton.vue'
import PushOnNotice from './PushOnNotice.vue'

const { state, justOn, openSheet } = usePushAlerts()
</script>

<template>
  <PushOnNotice v-if="state === 'ON' && justOn" />
  <section v-else-if="state === 'UNSUPPORTED'" class="card-box plain">
    <h2>이 브라우저에서는<br />알림을 받을 수 없어요</h2>
    <p>
      경보 보기와 수색 참여는<br />
      그대로 할 수 있어요.
    </p>
  </section>
  <section v-else-if="state !== 'HIDDEN' && state !== 'ON'" class="card-box">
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
.card-box.plain {
  background: var(--bg);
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
