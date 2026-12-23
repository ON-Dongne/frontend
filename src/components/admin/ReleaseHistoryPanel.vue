<script setup>
// 005 해제 감사 이력 (US4, FR-018~FR-020, FR-023). 이력에는 경보 번호, 출처, TEST 여부, 근거, 상태, 건수만 있고 이름·원문·장소는
// 없다. 재시도가 필요한 해제는 여기서도 다시 시도할 수 있다. 실패 응답은 공통 요청 함수가 토스트로 알린다
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import { listReleases, retryRelease } from '@/api/admin'
import { useToastStore } from '@/stores/toast'
import { monthDay, clockTime } from '@/utils/format'
import LoadingLabel from '@/components/common/LoadingLabel.vue'
import SkeletonList from '@/components/skeleton/SkeletonList.vue'
import { DOMAIN_LABEL, PURGE_LABEL, REASON_LABEL, purgeText } from './releaseLabels'

const PAGE_SIZE = 20
// 서버가 스스로 이어 가는 상태. 이 상태가 목록에 있을 때만 다시 조회한다
const MOVING_STATUSES = ['IN_PROGRESS', 'VERIFYING']
const REFRESH_MS = 12_000

const props = defineProps({
  // 바뀌면 처음부터 다시 불러온다. 관제 화면이 해제나 다시 시도 뒤 올린다
  refreshKey: { type: Number, default: 0 },
})
// refreshed: 자동으로 다시 조회한 이력. 관제 화면이 위쪽 해제 결과의 상태를 함께 맞춘다
const emit = defineEmits(['retried', 'refreshed'])

const toast = useToastStore()
const items = ref([])
const total = ref(0)
const page = ref(0)
const status = ref('')
const loading = ref(false)
const failed = ref(false)
const retrying = ref(null)
let seq = 0
let refreshTimer = null
let refreshing = false

async function load(reset) {
  const next = reset ? 0 : page.value + 1
  const mine = ++seq
  loading.value = true
  failed.value = false
  try {
    const res = await listReleases(
      { page: next, size: PAGE_SIZE, purgeStatus: status.value || null },
      { suppressToast: true },
    )
    if (mine !== seq) return
    const list = res?.items ?? []
    items.value = reset ? list : [...items.value, ...list]
    total.value = res?.total ?? items.value.length
    page.value = next
  } catch {
    if (mine === seq) failed.value = true
  } finally {
    if (mine === seq) loading.value = false
  }
}

// 펼친 쪽수만큼 조용히 다시 조회한다. 실패하면 보던 목록을 그대로 두고 다음 차례에 다시 한다
async function refresh() {
  if (refreshing || loading.value || retrying.value != null) return
  const mine = seq
  refreshing = true
  try {
    const pages = await Promise.all(
      Array.from({ length: page.value + 1 }, (_, p) =>
        listReleases({ page: p, size: PAGE_SIZE, purgeStatus: status.value || null }, { suppressToast: true }),
      ),
    )
    if (mine !== seq || retrying.value != null) return
    failed.value = false
    items.value = pages.flatMap((res) => res?.items ?? [])
    total.value = pages[0]?.total ?? items.value.length
    emit('refreshed', items.value)
  } catch {
    // 다음 차례에 다시 조회한다
  } finally {
    refreshing = false
  }
}

function stopRefresh() {
  clearInterval(refreshTimer)
  refreshTimer = null
}

const hasMoving = computed(() => items.value.some((item) => MOVING_STATUSES.includes(item.purgeStatus)))

async function onRetry(item) {
  retrying.value = item.releaseId
  try {
    const next = await retryRelease(item.releaseId)
    toast.show(`경보 #${next.alertId} ${purgeText(next)}`, next.purgeStatus === 'RETRY_NEEDED' ? 'error' : 'info')
    emit('retried', next)
    await load(true)
  } catch {
    // 공통 요청 함수가 토스트를 띄운다
  } finally {
    retrying.value = null
  }
}

const releasedText = (iso) => (iso ? `${monthDay(iso)} ${clockTime(iso)}` : '')

// 도메인별 파기 건수와 시도 횟수(FR-018). 확인 파기도 한 번의 시도로 세므로 횟수만으로 실패 여부를 말하지 않는다
const stepsText = (item) =>
  (item.steps ?? [])
    .map((s) => `${DOMAIN_LABEL[s.domain] ?? s.domain} ${s.deletedCount}건(시도 ${s.attempts}회)`)
    .join(' · ')

// 실패했다가 재시도로 끝난 도메인(US4/AC2). 서버는 성공한 뒤에도 마지막 실패 이름(lastError)을 남긴다
const recoveredText = (item) => {
  const names = (item.steps ?? [])
    .filter((s) => s.status === 'DONE' && s.lastError)
    .map((s) => DOMAIN_LABEL[s.domain] ?? s.domain)
  return names.length ? `실패 뒤 재시도로 파기: ${names.join(', ')}` : ''
}

// 마지막 시도 시각과, 끝났으면 완료 시각
function timeText(item) {
  const last = (item.steps ?? [])
    .map((s) => s.lastAttemptAt)
    .filter(Boolean)
    .toSorted()
    .at(-1)
  const parts = []
  if (last) parts.push(`마지막 시도 ${releasedText(last)}`)
  if (item.completedAt) parts.push(`완료 ${releasedText(item.completedAt)}`)
  return parts.join(' · ')
}

watch(status, () => load(true))
watch(
  () => props.refreshKey,
  () => load(true),
)
watch(hasMoving, (moving) => {
  stopRefresh()
  if (moving) refreshTimer = setInterval(refresh, REFRESH_MS)
})
onMounted(() => load(true))
onUnmounted(() => {
  seq++
  stopRefresh()
})
</script>

<template>
  <section class="history" aria-label="해제 이력">
    <div class="head">
      <select v-model="status" class="filter" aria-label="파기 상태로 거르기">
        <option value="">전체</option>
        <option v-for="(label, key) in PURGE_LABEL" :key="key" :value="key">{{ label }}</option>
      </select>
      <span class="sub">{{ total }}건</span>
    </div>

    <p v-if="failed" class="empty" role="alert">
      해제 이력을 불러오지 못했어요.
      <button type="button" class="more" @click="load(true)">다시 불러오기</button>
    </p>
    <SkeletonList v-else-if="loading && !items.length" label="해제 이력을 불러오는 중" />
    <p v-else-if="!items.length" class="empty">해제한 경보가 없어요.</p>

    <ul v-if="items.length">
      <li v-for="item in items" :key="item.releaseId" :class="{ failed: item.purgeStatus === 'RETRY_NEEDED' }">
        <div class="row">
          <strong>경보 #{{ item.alertId }}</strong>
          <span v-if="item.isTest" class="test">TEST</span>
          <!-- TEST 경보는 배지로 이미 보이므로 출처 글자를 겹쳐 쓰지 않는다 -->
          <span class="meta">{{ item.source === 'TEST' ? '' : `${item.source} · ` }}{{ releasedText(item.releasedAt) }}</span>
        </div>
        <div class="row">
          <span class="meta">근거 {{ REASON_LABEL[item.reason] ?? item.reason }}</span>
          <span class="meta">관리자 #{{ item.releasedBy }}</span>
        </div>
        <div v-if="item.steps?.length" class="row">
          <span class="meta">{{ stepsText(item) }}</span>
        </div>
        <div v-if="recoveredText(item)" class="row">
          <span class="meta">{{ recoveredText(item) }}</span>
        </div>
        <div v-if="timeText(item)" class="row">
          <span class="meta">{{ timeText(item) }}</span>
        </div>
        <div class="row">
          <span class="state" role="status">{{ purgeText(item) }}</span>
          <button
            v-if="item.purgeStatus === 'RETRY_NEEDED'"
            type="button"
            class="retry"
            :disabled="retrying != null"
            :aria-busy="retrying === item.releaseId"
            @click="onRetry(item)"
          >
            <LoadingLabel :loading="retrying === item.releaseId" text="다시 시도하는 중">다시 시도</LoadingLabel>
          </button>
        </div>
      </li>
    </ul>

    <button
      v-if="items.length < total && !failed"
      type="button"
      class="more"
      :disabled="loading"
      :aria-busy="loading"
      @click="load(false)"
    >
      <LoadingLabel :loading="loading" text="불러오는 중">더 보기</LoadingLabel>
    </button>
  </section>
</template>

<style scoped>
.history {
  display: grid;
  gap: 8px;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.filter {
  min-height: var(--tap);
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font-size: 13px;
}
.sub,
.meta {
  font-size: 12px;
  color: var(--mute);
}
.empty {
  margin: 0;
  font-size: 13px;
  color: var(--mute);
}
ul {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 8px;
}
li {
  display: grid;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  min-width: 0;
}
li.failed {
  border-color: var(--danger);
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.row strong {
  font-size: 14px;
  color: var(--ink);
}
.test {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--line);
  color: var(--mute);
  font-size: 11px;
  font-weight: 700;
}
.state {
  font-size: 13px;
  font-weight: 700;
  color: var(--ink);
}
li.failed .state {
  color: var(--danger);
}
.retry,
.more {
  min-height: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.retry {
  border-color: var(--danger);
  color: var(--danger);
}
.retry:disabled,
.more:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
