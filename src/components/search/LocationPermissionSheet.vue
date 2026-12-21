<script setup>
import { computed } from 'vue'
import ModalSheet from '@/components/common/ModalSheet.vue'
import AppButton from '@/components/common/AppButton.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  reason: { type: String, default: 'DENIED' },
  message: { type: String, default: '' },
})
const emit = defineEmits(['close', 'retry'])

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
  return '브라우저 주소창 왼쪽 자물쇠 또는 위치 아이콘이나 기기 설정에서 위치 권한을 "허용"으로 바꿔 주세요.'
})
</script>

<template>
  <ModalSheet :open="open" label="위치 권한 안내" @close="emit('close')">
    <div class="head">
      <h2 class="title">위치 허용이 필요해요</h2>
      <button type="button" class="close-btn" aria-label="닫기" @click="emit('close')">닫기</button>
    </div>
    <p class="msg">{{ message || '수색에 참여하려면 현재 위치를 확인해야 합니다.' }}</p>
    <p class="guide">{{ guideText }}</p>
    <AppButton v-if="reason !== 'INSECURE_CONTEXT' && reason !== 'UNSUPPORTED'" variant="on" @click="emit('retry')">
      권한 다시 확인하기
    </AppButton>
    <AppButton variant="ghost" @click="emit('close')">닫기</AppButton>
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
  margin: 10px 0 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--danger);
}
.guide {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--mute);
  line-height: 1.55;
}
</style>
