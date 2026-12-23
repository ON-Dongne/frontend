<script setup>
// 관제 제보 목록 (004 FR-021, FR-022). 새 제보, 경찰 전달 완료, 숨김 사이를 오가며 되돌릴 수 있다
import { ref, reactive, computed, watch, onBeforeUnmount } from 'vue'
import { updateReportStatus, fetchReportPhotoBlob } from '@/api/admin'
import { useToastStore } from '@/stores/toast'
import AppSpinner from '@/components/common/AppSpinner.vue'
import SkeletonList from '@/components/skeleton/SkeletonList.vue'
import { clockTime } from '@/utils/format'
import { addressOf } from '@/utils/kakaoMap'

const props = defineProps({
  alertId: { type: Number, default: null },
  reports: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  selectedReportId: { type: Number, default: null },
})

const emit = defineEmits(['status-changed', 'select-report', 'open-photo'])

const toast = useToastStore()
const updatingId = ref(null)
const photoModalOpen = ref(false)
const photoLoading = ref(false)
const photoError = ref('')
const photoObjectUrl = ref('')
const photoReport = ref(null)
let photoSeq = 0

const STATUS_LABEL = {
  UNHANDLED: '새 제보',
  FORWARDED: '경찰 전달 완료',
  HIDDEN: '숨김',
}
const FORWARD = { status: 'FORWARDED', label: '경찰에 전달했어요', main: true }
const HIDE = { status: 'HIDDEN', label: '숨기기' }
const ACTIONS = {
  UNHANDLED: [FORWARD, HIDE],
  FORWARDED: [{ status: 'UNHANDLED', label: '새 제보로 되돌리기' }, HIDE],
  HIDDEN: [{ status: 'UNHANDLED', label: '다시 보이기' }, FORWARD],
}

const sortedReports = computed(() =>
  [...props.reports].sort((a, b) => {
    const tA = new Date(a.createdAt ?? a.seenAt ?? 0).getTime()
    const tB = new Date(b.createdAt ?? b.seenAt ?? 0).getTime()
    if (tB !== tA) return tB - tA
    return Number(b.reportId) - Number(a.reportId)
  }),
)

// 경찰에 알릴 때 쓰는 주소. 좌표를 주소로 바꾸지 못하면 비워 둔다(지도의 핀으로 확인)
const addresses = reactive({})
watch(
  () => props.reports,
  async (list) => {
    for (const r of list) {
      if (r.lat == null || r.lng == null || r.reportId in addresses) continue
      addresses[r.reportId] = ''
      addresses[r.reportId] = (await addressOf({ lat: Number(r.lat), lng: Number(r.lng) })) ?? ''
    }
  },
  { immediate: true },
)
watch(
  () => props.alertId,
  () => Object.keys(addresses).forEach((id) => delete addresses[id]),
)

function revokePhotoUrl() {
  if (photoObjectUrl.value) {
    URL.revokeObjectURL(photoObjectUrl.value)
    photoObjectUrl.value = ''
  }
}

function closePhotoModal() {
  photoSeq += 1
  photoModalOpen.value = false
  photoLoading.value = false
  photoError.value = ''
  photoReport.value = null
  revokePhotoUrl()
}

async function openPhoto(report) {
  emit('open-photo', report)
  const seq = ++photoSeq
  revokePhotoUrl()
  photoReport.value = report
  photoModalOpen.value = true
  photoLoading.value = true
  photoError.value = ''

  try {
    const blob = await fetchReportPhotoBlob(report.reportId)
    if (seq !== photoSeq) return
    photoObjectUrl.value = URL.createObjectURL(blob)
  } catch (err) {
    if (seq !== photoSeq) return
    photoError.value = err?.message || '사진을 불러오지 못했어요.'
  } finally {
    if (seq === photoSeq) {
      photoLoading.value = false
    }
  }
}

async function onChangeStatus(report, nextStatus) {
  if (!report || report.status === nextStatus || updatingId.value === report.reportId) return
  updatingId.value = report.reportId
  try {
    const res = await updateReportStatus(report.reportId, nextStatus)
    emit('status-changed', {
      reportId: report.reportId,
      status: res?.status ?? nextStatus,
      response: res,
    })
  } catch (err) {
    toast.show(err?.message || '제보 상태를 바꾸지 못했어요.', 'error')
  } finally {
    updatingId.value = null
  }
}

onBeforeUnmount(closePhotoModal)
</script>

<template>
  <section class="feed" aria-label="제보 목록">
    <h2>제보 목록</h2>

    <SkeletonList v-if="loading" label="제보 목록을 불러오는 중" />
    <p v-else-if="!sortedReports.length" class="empty-msg">아직 들어온 제보가 없어요.</p>

    <ul v-else class="report-list">
      <li
        v-for="r in sortedReports"
        :key="r.reportId"
        class="report-item"
        :class="{ selected: selectedReportId === r.reportId, hidden: r.status === 'HIDDEN' }"
      >
        <button type="button" class="report-select" @click="emit('select-report', r)">
          <span class="report-meta">
            {{ clockTime(r.seenAt ?? r.createdAt) }}
            <span class="badge" :class="`status-${r.status?.toLowerCase()}`">
              {{ STATUS_LABEL[r.status] ?? r.status }}
            </span>
          </span>
          <span class="report-memo">{{ r.memo }}</span>
          <span v-if="addresses[r.reportId]" class="report-addr">{{ addresses[r.reportId] }}</span>
        </button>

        <button
          v-if="r.hasPhoto || r.photoUrl"
          type="button"
          class="photo-btn"
          @click="openPhoto(r)"
        >
          사진 보기
        </button>
        <div class="actions" role="group" :aria-label="`제보 #${r.reportId} 처리`">
          <button
            v-for="act in ACTIONS[r.status] ?? []"
            :key="act.status"
            type="button"
            :class="{ main: act.main }"
            :disabled="updatingId === r.reportId"
            @click="onChangeStatus(r, act.status)"
          >
            {{ act.label }}
          </button>
        </div>
      </li>
    </ul>
    <p class="privacy">제보한 사람의 이름은 보이지 않아요</p>

    <div v-if="photoModalOpen" class="photo-backdrop" @click.self="closePhotoModal">
      <section class="photo-modal" role="dialog" aria-modal="true" aria-label="제보 사진 미리보기">
        <div class="photo-head">
          <h3>제보 #{{ photoReport?.reportId }} 사진</h3>
          <button type="button" class="photo-close" @click="closePhotoModal">닫기</button>
        </div>
        <div v-if="photoLoading" class="photo-state">
          <AppSpinner :size="32" label="사진을 불러오는 중" />
        </div>
        <p v-else-if="photoError" class="photo-state err">{{ photoError }}</p>
        <img
          v-else-if="photoObjectUrl"
          :src="photoObjectUrl"
          :alt="`제보 ${photoReport?.reportId} 첨부 사진`"
          class="photo-img"
        />
      </section>
    </div>
  </section>
</template>

<style scoped>
.feed {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--card);
}
h2 {
  margin: 0 4px;
  font-size: 18px;
}
.empty-msg {
  margin: 0;
  padding: 32px 12px;
  border-radius: 12px;
  background: var(--bg);
  color: var(--mute);
  font-size: 15px;
  text-align: center;
}
.report-list {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.report-item {
  display: grid;
  gap: 10px;
  padding: 14px 16px;
  border: 2px solid transparent;
  border-radius: 12px;
  background: var(--bg);
}
.report-item.selected {
  border-color: var(--brand);
}
.report-item.hidden .report-select {
  opacity: 0.6;
}
.report-select {
  display: grid;
  gap: 4px;
  width: 100%;
  min-height: var(--tap);
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.report-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  color: var(--mute);
  font-size: 14px;
}
.badge {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}
.status-unhandled {
  background: var(--gobg);
  color: var(--go-ink);
}
.status-forwarded {
  background: var(--okbg);
  color: var(--ok);
}
.status-hidden {
  background: var(--line);
  color: var(--ink);
}
.report-memo {
  font-size: 17px;
  font-weight: 700;
  line-height: 1.45;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.report-addr {
  font-size: 15px;
}
.photo-btn {
  justify-self: start;
  min-height: var(--tap);
  padding: 0;
  border: 0;
  background: none;
  color: var(--on-ink);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}
.actions {
  display: flex;
  gap: 8px;
}
.actions button {
  flex: 1;
  min-height: 48px;
  padding: 0 10px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  color: var(--ink);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}
.actions button.main {
  flex: 2;
  border-color: var(--brand);
  color: var(--on-ink);
}
.actions button:disabled {
  opacity: 0.5;
  cursor: default;
}
.report-select:focus-visible,
.photo-btn:focus-visible,
.actions button:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.privacy {
  margin: auto 0 0;
  padding-top: 8px;
  color: var(--mute);
  font-size: 13px;
  text-align: center;
}
.photo-backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-sheet);
  background: var(--backdrop);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.photo-modal {
  width: 100%;
  max-width: 560px;
  max-height: 90dvh;
  overflow-y: auto;
  border-radius: var(--radius-lg);
  background: var(--card);
  color: var(--ink);
  padding: 16px;
  box-shadow: var(--shadow-float);
}
.photo-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}
.photo-head h3 {
  margin: 0;
  font-size: 16px;
}
.photo-close {
  min-height: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--bg);
  color: var(--ink);
  cursor: pointer;
}
.photo-state {
  margin: 0;
  padding: 24px 0;
  text-align: center;
  color: var(--mute);
  font-size: 14px;
}
.photo-state.err {
  color: var(--danger);
}
.photo-img {
  display: block;
  width: 100%;
  max-height: 70dvh;
  object-fit: contain;
  border-radius: var(--radius);
  background: var(--bg);
}
</style>
