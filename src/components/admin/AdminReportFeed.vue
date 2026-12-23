<script setup>
import { ref, computed, onBeforeUnmount } from 'vue'
import { updateReportStatus, fetchReportPhotoBlob } from '@/api/admin'
import { useToastStore } from '@/stores/toast'
import AppSpinner from '@/components/common/AppSpinner.vue'
import SkeletonList from '@/components/skeleton/SkeletonList.vue'
import { clockTime } from '@/utils/format'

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

const STATUS_OPTIONS = [
  { value: 'UNHANDLED', label: '미처리' },
  { value: 'FORWARDED', label: '경찰 전달 완료' },
  { value: 'HIDDEN', label: '숨김' },
]

const STATUS_LABEL = {
  UNHANDLED: '미처리',
  FORWARDED: '경찰 전달 완료',
  HIDDEN: '숨김',
}

const sortedReports = computed(() =>
  [...props.reports].sort((a, b) => {
    const tA = new Date(a.createdAt ?? a.seenAt ?? 0).getTime()
    const tB = new Date(b.createdAt ?? b.seenAt ?? 0).getTime()
    if (tB !== tA) return tB - tA
    return Number(b.reportId) - Number(a.reportId)
  }),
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
    toast.show(err?.message || '제보 상태를 바꾸지 못했습니다.', 'error')
  } finally {
    updatingId.value = null
  }
}

onBeforeUnmount(closePhotoModal)
</script>

<template>
  <section class="feed" aria-label="목격 제보 피드">
    <div class="feed-head">
      <h2 class="feed-title">목격 제보 목록</h2>
      <span class="sub">최신순 {{ sortedReports.length }}건</span>
    </div>

    <SkeletonList v-if="loading" label="제보 목록을 불러오는 중" />
    <p v-else-if="!sortedReports.length" class="empty-msg">
      선택된 경보에 접수된 제보가 없습니다.
    </p>

    <ul v-else class="report-list">
      <li
        v-for="r in sortedReports"
        :key="r.reportId"
        class="report-item"
        :class="{
          selected: selectedReportId === r.reportId,
          hidden: r.status === 'HIDDEN',
        }"
      >
        <button
          type="button"
          class="report-select"
          @click="emit('select-report', r)"
        >
          <div class="report-meta">
            <span class="badge" :class="`status-${r.status?.toLowerCase()}`">
              {{ STATUS_LABEL[r.status] ?? r.status }}
            </span>
            <span class="sub">{{ clockTime(r.seenAt ?? r.createdAt) }}</span>
            <span class="sub">#{{ r.reportId }}</span>
          </div>
          <p class="report-memo">{{ r.memo }}</p>
        </button>

        <div class="report-controls">
          <button
            v-if="r.hasPhoto || r.photoUrl"
            type="button"
            class="photo-btn"
            @click="openPhoto(r)"
          >
            사진 보기
          </button>

          <div class="status-group" role="group" :aria-label="`${r.reportId}번 제보 상태 변경`">
            <button
              v-for="opt in STATUS_OPTIONS"
              :key="opt.value"
              type="button"
              class="status-btn"
              :class="{ active: r.status === opt.value }"
              :disabled="updatingId === r.reportId"
              @click="onChangeStatus(r, opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
      </li>
    </ul>

    <div v-if="photoModalOpen" class="photo-backdrop" @click.self="closePhotoModal">
      <section class="photo-modal" role="dialog" aria-modal="true" aria-label="제보 사진 미리보기">
        <div class="photo-head">
          <h3>제보 #{{ photoReport?.reportId }} 사진</h3>
          <button type="button" class="photo-close" @click="closePhotoModal">닫기</button>
        </div>
        <div v-if="photoLoading" class="photo-state"><AppSpinner :size="32" label="사진을 불러오는 중" /></div>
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
  display: grid;
  gap: 10px;
}
.feed-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.feed-title {
  margin: 0;
  font-size: 16px;
}
.empty-msg {
  margin: 0;
  padding: 18px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg);
  color: var(--mute);
  font-size: 13px;
  text-align: center;
}
.report-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}
.report-item {
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  padding: 10px;
  display: grid;
  gap: 8px;
}
.report-item.selected {
  border-color: var(--brand);
  box-shadow: 0 0 0 1px var(--brand);
}
.report-item.hidden {
  opacity: 0.6;
}
.report-select {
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
  gap: 6px;
  margin-bottom: 4px;
}
.badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}
.status-unhandled {
  background: var(--gobg);
  color: var(--go);
}
.status-forwarded {
  background: var(--okbg);
  color: var(--ok);
}
.status-hidden {
  background: var(--bg);
  color: var(--mute);
}
.report-memo {
  margin: 0;
  font-size: 14px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.report-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.photo-btn {
  min-height: var(--tap);
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--bg);
  color: var(--ink);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.status-group {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.status-btn {
  min-height: var(--tap);
  padding: 0 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font-size: 12px;
  cursor: pointer;
}
.status-btn.active {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--on-fg);
  font-weight: 700;
}
.status-btn:disabled {
  opacity: 0.5;
  cursor: default;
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
