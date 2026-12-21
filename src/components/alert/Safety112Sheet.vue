<script setup>
import { ref, watch } from 'vue'
import { requestPermissionAndLocate } from '@/composables/useGeolocation'
import { addressOf } from '@/utils/kakaoMap'
import ModalSheet from '@/components/common/ModalSheet.vue'
import AppButton from '@/components/common/AppButton.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  isTest: { type: Boolean, default: false },
  sourceLabel: { type: String, default: '' },
})
const emit = defineEmits(['close'])

const addrLoading = ref(false)
const resolvedAddr = ref('')
const copied = ref(false)
const copyError = ref('')
const testBlockedNotice = ref('')
let lookupSeq = 0

async function resolveCurrentAddress() {
  const seq = ++lookupSeq
  addrLoading.value = true
  resolvedAddr.value = ''
  copied.value = false
  copyError.value = ''
  testBlockedNotice.value = ''

  try {
    const loc = await requestPermissionAndLocate(5000)
    if (seq !== lookupSeq) return
    if (!loc.ok || !loc.point) {
      resolvedAddr.value = ''
      return
    }
    const addr = await addressOf({ lat: loc.point.lat, lng: loc.point.lng })
    if (seq !== lookupSeq) return
    resolvedAddr.value = addr || ''
  } catch {
    if (seq === lookupSeq) {
      resolvedAddr.value = ''
    }
  } finally {
    if (seq === lookupSeq) {
      addrLoading.value = false
    }
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      resolveCurrentAddress()
    } else {
      lookupSeq += 1
      copied.value = false
      copyError.value = ''
      testBlockedNotice.value = ''
    }
  },
  { immediate: true },
)

async function copyAddress() {
  if (!resolvedAddr.value) return
  copyError.value = ''
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(resolvedAddr.value)
    } else {
      throw new Error('Clipboard unavailable')
    }
    copied.value = true
  } catch {
    try {
      const textarea = document.createElement('textarea')
      textarea.value = resolvedAddr.value
      textarea.setAttribute('readonly', '')
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(textarea)
      if (!ok) throw new Error('execCommand failed')
      copied.value = true
    } catch {
      copied.value = false
      copyError.value = '복사에 실패했어요. 주소를 직접 확인해 주세요.'
    }
  }
}

function onTestCallClick() {
  testBlockedNotice.value = '시연용 TEST 경보라 실제 112 전화를 연결하지 않습니다.'
}
</script>

<template>
  <ModalSheet :open="open" label="112 신고 안전 안내" @close="emit('close')">
    <div class="safety-sheet">
      <div class="sheet-head">
        <h2 class="sheet-title">112 신고 전 안전 안내</h2>
        <button type="button" class="close-btn" aria-label="닫기" @click="emit('close')">
          닫기
        </button>
      </div>

      <p class="safety-warn" role="alert">
        직접 데려가거나 다가가지 마세요. 안전한 거리에서 현재 위치를 경찰에 알려 주세요
      </p>

      <div class="addr-box">
        <span class="addr-label">현재 위치 주소</span>
        <p class="addr-text">
          <template v-if="addrLoading">현재 위치를 확인하는 중…</template>
          <template v-else-if="resolvedAddr">{{ resolvedAddr }}</template>
          <template v-else>위치 주소를 확인하지 못했어요</template>
        </p>
        <AppButton
          v-if="resolvedAddr && !addrLoading"
          variant="ghost"
          class="copy-btn"
          @click="copyAddress"
        >
          {{ copied ? '주소를 복사했어요' : '주소 복사' }}
        </AppButton>
        <p v-if="copyError" class="copy-err" role="status">{{ copyError }}</p>
      </div>

      <template v-if="isTest">
        <AppButton variant="danger" @click="onTestCallClick">
          112 신고 연결 (시연용 차단)
        </AppButton>
        <p v-if="testBlockedNotice" class="test-notice" role="status">
          {{ testBlockedNotice }}
        </p>
      </template>
      <AppButton v-else variant="danger" href="tel:112">112 전화 연결</AppButton>

      <div class="footer-info">
        <p v-if="sourceLabel" class="source-text">{{ sourceLabel }}</p>
        <p class="center-text">실종아동 등 신고 및 상담: 경찰청 실종아동찾기센터 182</p>
      </div>
    </div>
  </ModalSheet>
</template>

<style scoped>
.safety-sheet {
  display: grid;
  gap: 12px;
}
.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.sheet-title {
  margin: 0;
  font-size: 18px;
}
.close-btn {
  min-width: var(--tap);
  min-height: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.safety-warn {
  margin: 0;
  padding: 12px;
  border-radius: var(--radius);
  background: var(--alert-red-bg);
  color: var(--alert-red);
  font-size: 14px;
  font-weight: 700;
  line-height: 1.5;
}
.addr-box {
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg);
}
.addr-label {
  display: block;
  margin-bottom: 4px;
  font-size: 12px;
  color: var(--mute);
}
.addr-text {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.copy-btn {
  min-height: var(--tap);
  border: 1px solid var(--line);
}
.copy-err {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--danger);
}
.test-notice {
  margin: 0;
  padding: 10px 12px;
  border-radius: var(--radius);
  background: var(--gobg);
  color: var(--go);
  font-size: 13px;
  font-weight: 600;
}
.footer-info {
  padding-top: 8px;
  border-top: 1px solid var(--line);
  font-size: 12px;
  color: var(--mute);
  line-height: 1.5;
}
.source-text,
.center-text {
  margin: 0;
}
.source-text {
  margin-bottom: 2px;
  font-weight: 600;
}
</style>
