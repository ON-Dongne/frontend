<script setup>
import { ref, computed, watch } from 'vue'
import { requestPermissionAndLocate } from '@/composables/useGeolocation'
import { addressOf } from '@/utils/kakaoMap'
import { clockTime, spokenDescription } from '@/utils/format'
import ModalSheet from '@/components/common/ModalSheet.vue'
import SkeletonBar from '@/components/skeleton/SkeletonBar.vue'
import AppButton from '@/components/common/AppButton.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  isTest: { type: Boolean, default: false },
  sourceLabel: { type: String, default: '' },
  alert: { type: Object, default: null },
  seenAt: { type: [Date, String], default: null }, // 없으면 창을 연 시각
})
const emit = defineEmits(['close'])

const openedAt = ref(new Date())
const description = computed(() => spokenDescription(props.alert))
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
      openedAt.value = new Date()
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
        <h2 class="sheet-title">112에 전화하기 전에</h2>
        <button type="button" class="close-btn" aria-label="닫기" @click="emit('close')">
          닫기
        </button>
      </div>

      <!-- 문장은 004 FR-018이 정한 그대로 쓴다 -->
      <p class="safety-warn" role="alert">
        직접 데려가거나 다가가지 마세요. 안전한 거리에서 현재 위치를 경찰에 알려 주세요
      </p>

      <section class="say">
        <h3>경찰에 이렇게 말하세요</h3>
        <dl>
          <dt>지금 위치</dt>
          <dd class="addr">
            <span>
              <template v-if="addrLoading">
                <SkeletonBar :w="180" :h="18" />
                <span class="sr-only" role="status">현재 위치를 확인하는 중</span>
              </template>
              <template v-else-if="resolvedAddr">{{ resolvedAddr }}</template>
              <template v-else>위치 주소를 확인하지 못했어요</template>
            </span>
            <button
              v-if="resolvedAddr && !addrLoading"
              type="button"
              class="copy-btn"
              aria-label="주소 복사"
              @click="copyAddress"
            >
              {{ copied ? '복사했어요' : '복사' }}
            </button>
          </dd>
          <template v-if="description">
            <dt>찾는 분</dt>
            <dd>{{ description }}</dd>
          </template>
          <dt>본 시각</dt>
          <dd>{{ clockTime(seenAt ?? openedAt) }}</dd>
        </dl>
        <p v-if="copyError" class="copy-err" role="status">{{ copyError }}</p>
      </section>

      <template v-if="isTest">
        <AppButton variant="danger" class="call" @click="onTestCallClick">
          112에 전화하기 (시연용 차단)
        </AppButton>
        <p v-if="testBlockedNotice" class="test-notice" role="status">
          {{ testBlockedNotice }}
        </p>
      </template>
      <AppButton v-else variant="danger" class="call" href="tel:112">112에 전화하기</AppButton>

      <div class="footer-info">
        <p>경찰청 실종아동찾기센터는 182번이에요</p>
        <p v-if="sourceLabel">{{ sourceLabel }}</p>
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
  flex: none;
  min-width: var(--tap);
  min-height: var(--tap);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--mute);
  font-size: 14px;
  cursor: pointer;
}
.safety-warn {
  margin: 0;
  font-weight: 700;
  line-height: 1.45;
}
.say {
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg);
}
.say h3 {
  margin: 0 0 8px;
  font-size: 14px;
}
.say dl {
  display: grid;
  grid-template-columns: 68px minmax(0, 1fr);
  gap: 10px 8px;
  margin: 0;
  font-size: 15px;
}
.say dt {
  color: var(--mute);
}
.say dd {
  margin: 0;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.addr {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.copy-btn {
  flex: none;
  min-width: 56px;
  min-height: var(--tap);
  margin: -8px 0;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}
.copy-err {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--danger);
}
.call {
  margin-top: 0;
}
.test-notice {
  margin: 0;
  padding: 10px 12px;
  border-radius: var(--radius);
  background: var(--gobg);
  color: var(--go-ink);
  font-size: 13px;
  font-weight: 600;
}
.footer-info {
  font-size: 13px;
  color: var(--mute);
  text-align: center;
}
.footer-info p {
  margin: 0;
}
</style>
