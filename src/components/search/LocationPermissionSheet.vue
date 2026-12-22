<script setup>
import { computed } from 'vue'
import ModalSheet from '@/components/common/ModalSheet.vue'
import AppButton from '@/components/common/AppButton.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  reason: { type: String, default: 'DENIED' },
  message: { type: String, default: '' },
})
const emit = defineEmits(['close', 'retry', 'view-map'])

const denied = computed(() => props.reason === 'DENIED')
const canRetry = computed(() => !['INSECURE_CONTEXT', 'UNSUPPORTED'].includes(props.reason))

const guideText = computed(() => {
  if (props.reason === 'INSECURE_CONTEXT') {
    return 'http:// 주소에서는 브라우저가 위치 권한을 막습니다. HTTPS 배포 주소로 접속해 주세요.'
  }
  if (props.reason === 'UNSUPPORTED') {
    return 'Chrome 또는 Safari 최신 브라우저로 열어 다시 시도해 주세요.'
  }
  if (props.reason === 'UNAVAILABLE') {
    return '실외 또는 창가에서 기기 GPS가 켜져 있는지 확인한 뒤 다시 시도해 주세요.'
  }
  return '주소창 왼쪽 버튼을 누르고 권한에서 위치를 허용으로 바꿔 주세요. 그래도 안 되면 기기 설정에서 브라우저의 위치 권한을 확인해 주세요.'
})
</script>

<template>
  <ModalSheet :open="open" label="위치 권한 안내" @close="emit('close')">
    <div class="head">
      <h2 class="title">위치를 켜야 지나온 길이 기록돼요</h2>
      <button type="button" class="close-btn" aria-label="닫기" @click="emit('close')">닫기</button>
    </div>
    <p class="msg">수색하는 동안만 쓰고, 마치면 바로 꺼요</p>
    <div class="guide">
      <b>{{ denied ? '이 휴대폰에서 켜는 방법' : message || '현재 위치를 확인하지 못했어요' }}</b>
      <p>{{ guideText }}</p>
    </div>
    <AppButton v-if="canRetry" variant="on" @click="emit('retry')">
      {{ denied ? '설정을 바꿨어요. 다시 시작' : '다시 시도' }}
    </AppButton>
    <AppButton variant="ghost" @click="emit('view-map')">지도만 볼게요</AppButton>
  </ModalSheet>
</template>

<style scoped>
.head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}
.close-btn {
  min-width: var(--tap);
  min-height: var(--tap);
  border: 0;
  background: transparent;
  color: var(--mute);
  cursor: pointer;
}
.msg {
  margin: 4px 0 12px;
  font-size: 14px;
}
.guide {
  padding: 14px;
  border-radius: var(--radius);
  background: var(--bg);
  font-size: 14px;
  line-height: 1.55;
}
.guide p {
  margin: 4px 0 0;
  word-break: keep-all;
}
</style>
