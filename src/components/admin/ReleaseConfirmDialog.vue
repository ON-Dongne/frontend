<script setup>
// 005 공식 해제 확인 단계 (FR-001, FR-023). 대상 요약, 함께 해제될 묶인 경보 수, 되돌릴 수 없음 안내, 근거 세 값 선택, 취소.
// 묶인 경보 수는 003 GET /api/admin/alerts의 incidentId로 센다(domain-calls.md 4장)
import { computed, ref, watch } from 'vue'
import LoadingLabel from '@/components/common/LoadingLabel.vue'
import ModalSheet from '@/components/common/ModalSheet.vue'
import { personLabel } from '@/utils/format'

const props = defineProps({
  open: { type: Boolean, default: false },
  alert: { type: Object, default: null },
  linkedCount: { type: Number, default: 0 },
  busy: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'confirm'])

const REASONS = [
  { value: 'FOUND', label: '실종자 발견' },
  { value: 'SOURCE_CONFIRMED', label: '출처에서 해제 확인' },
  { value: 'ERROR_OR_TEST', label: '오발령 또는 시험' },
]

const reason = ref(null)

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) reason.value = null
  },
)

const issuedText = computed(() =>
  props.alert?.issuedAt ? new Date(props.alert.issuedAt).toLocaleString('ko-KR') : '없음',
)

function close() {
  if (!props.busy) emit('close')
}

function confirm() {
  if (reason.value && !props.busy) emit('confirm', reason.value)
}
</script>

<template>
  <ModalSheet :open="open" label="공식 해제 확인" @close="close">
    <form v-if="alert" class="dialog" @submit.prevent="confirm">
      <h2>경보를 해제하고 기록을 지울까요?</h2>

      <dl class="summary">
        <div>
          <dt>대상</dt>
          <dd>{{ personLabel(alert.missingPerson) }} · 경보 #{{ alert.alertId }}</dd>
        </div>
        <div>
          <dt>지역</dt>
          <dd>{{ alert.regionName || '없음' }}</dd>
        </div>
        <div>
          <dt>발령</dt>
          <dd>{{ issuedText }}</dd>
        </div>
      </dl>

      <p v-if="linkedCount > 0" class="linked" role="note">
        같은 사람으로 묶인 경보 {{ linkedCount }}건도 함께 해제해요.
      </p>

      <p class="warn" role="note">
        되돌릴 수 없어요. 시민 화면에서 바로 사라지고 실종자 정보, 이웃이 지나온 길, 발길 지도, 제보와 사진을 모두 지워요. 해제한
        시각과 이유, 지운 건수만 남아요.
      </p>

      <fieldset class="reasons" :disabled="busy">
        <legend>해제하는 이유</legend>
        <label v-for="r in REASONS" :key="r.value" class="reason">
          <input v-model="reason" type="radio" name="release-reason" :value="r.value" />
          <span>{{ r.label }}</span>
        </label>
      </fieldset>

      <div class="actions">
        <button type="button" class="btn" :disabled="busy" @click="close">취소</button>
        <button type="submit" class="btn danger" :disabled="!reason || busy" :aria-busy="busy">
          <LoadingLabel :loading="busy" text="해제하는 중">해제하고 지우기</LoadingLabel>
        </button>
      </div>
    </form>
  </ModalSheet>
</template>

<style scoped>
.dialog {
  display: grid;
  gap: 12px;
  min-width: 0;
}
h2 {
  margin: 0;
  font-size: 17px;
}
.summary {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--bg);
}
.summary div {
  display: flex;
  gap: 8px;
  min-width: 0;
}
dt {
  flex: none;
  width: 36px;
  font-size: 13px;
  color: var(--mute);
}
dd {
  margin: 0;
  min-width: 0;
  font-size: 14px;
  overflow-wrap: anywhere;
}
.linked,
.warn {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
}
.linked {
  font-weight: 700;
  color: var(--on-ink);
}
.warn {
  color: var(--danger);
}
.reasons {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 0;
  border: 0;
}
legend {
  margin-bottom: 4px;
  font-size: 13px;
  font-weight: 700;
}
.reason {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  font-size: 14px;
  cursor: pointer;
}
.reason input {
  width: 20px;
  height: 20px;
  margin: 0;
}
.actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.btn {
  min-height: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--ink);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}
.btn.danger {
  border-color: var(--danger);
  background: var(--danger);
  color: var(--on-fg);
}
.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
