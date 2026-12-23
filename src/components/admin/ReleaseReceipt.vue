<script setup>
// 005 삭제 영수증 (FR-011, FR-012, FR-021). 해제한 경보에서 무엇을 몇 건 지웠는지 서버가 준 값으로 보여 준다.
// 서버가 완료를 알리기 전에는 다 지웠다고 말하지 않는다. 해제한 경보의 이름과 장소는 이 화면에도 남기지 않는다.
import { computed, ref, watch, onUnmounted } from 'vue'
import { listReleases, retryRelease } from '@/api/admin'
import LoadingLabel from '@/components/common/LoadingLabel.vue'
import { PURGE_LABEL, REASON_LABEL } from './releaseLabels'

const POLL_MS = 5000
const PAGE_SIZE = 20
const ROWS = [
  ['ALERT', '실종자 정보'],
  ['SEARCH', '이웃이 지나온 길'],
  ['DENSITY', '발길 지도'],
  ['REPORT', '제보와 사진'],
]

const props = defineProps({
  alertId: { type: Number, required: true },
  // 해제 API 응답의 releases. 다른 관리자가 해제해 통지만 받았으면 비어 있고, 해제 이력에서 찾아 채운다
  releases: { type: Array, default: () => [] },
})
const emit = defineEmits(['close', 'update'])

const items = ref([])
const retrying = ref(false)
let timer = null
let stopped = false

const status = computed(() => {
  const all = items.value.map((r) => r.purgeStatus)
  if (!all.length) return 'IN_PROGRESS'
  return (
    ['RETRY_NEEDED', 'IN_PROGRESS', 'VERIFYING'].find((s) => all.includes(s)) ??
    (all.every((s) => s === 'COMPLETED') ? 'COMPLETED' : 'IN_PROGRESS')
  )
})

const TEXT = {
  IN_PROGRESS: { title: '경보를 해제했어요', note: '기록을 지우고 있어요.' },
  VERIFYING: {
    title: '경보를 해제하고 지웠어요',
    note: '남은 것이 없는지 한 번 더 확인하고 있어요. 최대 1분 걸려요.',
  },
  RETRY_NEEDED: {
    title: '아직 다 지우지 못했어요',
    note: '시민 화면에서는 이미 사라졌어요. 남은 기록은 저절로 다시 지워요.',
  },
  COMPLETED: { title: '모두 지웠어요', note: '남은 것이 없는 것까지 확인했어요.' },
}
const text = computed(() => TEXT[status.value])

// 묶인 경보를 함께 해제했으면 건수를 더한다
const rows = computed(() =>
  ROWS.map(([domain, name]) => {
    const steps = items.value.flatMap((r) => (r.steps ?? []).filter((s) => s.domain === domain))
    return {
      domain,
      name,
      done:
        steps.length >= items.value.length &&
        steps.length > 0 &&
        steps.every((s) => s.status === 'DONE'),
      count: steps.reduce((sum, s) => sum + (s.deletedCount ?? 0), 0),
    }
  }),
)

const reason = computed(() => REASON_LABEL[items.value[0]?.reason])

function set(next) {
  items.value = next
  emit('update', {
    releases: next,
    cleared: ['ALERT', 'DENSITY'].every((d) => rows.value.find((r) => r.domain === d).done),
  })
}

async function refresh() {
  try {
    const res = await listReleases({ page: 0, size: PAGE_SIZE }, { suppressToast: true })
    if (stopped) return
    const mine = res?.items?.find((r) => Number(r.alertId) === props.alertId)
    if (mine) {
      const group = res.items.filter((r) => r.releaseGroupId === mine.releaseGroupId)
      set([mine, ...group.filter((r) => r !== mine)])
    }
  } catch {
    // 다음 차례에 다시 조회한다
  }
  schedule()
}

function schedule() {
  clearTimeout(timer)
  if (!stopped && status.value !== 'COMPLETED') timer = setTimeout(refresh, POLL_MS)
}

async function retry() {
  retrying.value = true
  try {
    for (const item of items.value.filter((r) => r.purgeStatus === 'RETRY_NEEDED')) {
      const next = await retryRelease(item.releaseId)
      set(items.value.map((r) => (r.releaseId === next.releaseId ? { ...r, ...next } : r)))
    }
  } catch {
    // 공통 요청 함수가 토스트를 띄운다
  } finally {
    retrying.value = false
    schedule()
  }
}

watch(
  () => [props.alertId, props.releases],
  ([, releases]) => {
    set(releases)
    if (releases.length) schedule()
    else refresh()
  },
  { immediate: true },
)
onUnmounted(() => {
  stopped = true
  clearTimeout(timer)
})
</script>

<template>
  <section class="receipt" :class="status.toLowerCase()" aria-label="해제 결과">
    <h2 role="status">{{ text.title }}</h2>
    <ul>
      <li v-for="row in rows" :key="row.domain">
        <i :class="{ done: row.done }" aria-hidden="true">{{ row.done ? '✓' : '·' }}</i>
        <span>{{ row.name }}</span>
        <b v-if="row.done">{{ row.count.toLocaleString('ko-KR') }}건</b>
        <b v-else class="wait">{{ status === 'RETRY_NEEDED' ? '아직 못 지움' : '지우는 중' }}</b>
      </li>
    </ul>
    <p class="kept">남긴 것: 해제한 시각, 이유{{ reason ? `(${reason})` : '' }}, 지운 건수</p>
    <p v-if="items.length > 1" class="kept">
      같은 사람으로 묶인 경보 {{ items.length }}건을 함께 해제했어요.
    </p>
    <div class="note">
      <b>{{ PURGE_LABEL[status] }}</b>
      <p>{{ text.note }}</p>
      <button
        v-if="status === 'RETRY_NEEDED'"
        type="button"
        class="btn primary"
        :disabled="retrying"
        :aria-busy="retrying"
        @click="retry"
      >
        <LoadingLabel :loading="retrying" text="다시 시도하는 중">지금 다시 지우기</LoadingLabel>
      </button>
    </div>
    <div class="actions">
      <button type="button" class="btn" @click="emit('close')">다른 경보 보기</button>
      <RouterLink :to="{ name: 'admin-tools', query: { tab: 'releases' } }" class="btn">
        지난 해제 기록
      </RouterLink>
    </div>
  </section>
</template>

<style scoped>
.receipt {
  display: grid;
  gap: 12px;
  align-content: start;
  padding: 22px;
  border: 2px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--card);
}
.receipt.verifying,
.receipt.completed {
  border-color: var(--ok);
}
.receipt.retry_needed {
  border-color: var(--danger);
}
h2 {
  margin: 0;
  font-size: 23px;
}
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 60px;
  border-bottom: 1px solid var(--line);
  font-size: 18px;
}
li span {
  flex: 1;
}
li b {
  font-size: 22px;
  white-space: nowrap;
}
li .wait {
  color: var(--mute);
  font-size: 15px;
}
i {
  width: 18px;
  color: var(--mute);
  font-style: normal;
  font-weight: 700;
}
i.done {
  color: var(--ok);
}
.kept {
  margin: 0;
  font-size: 14px;
}
.note {
  display: grid;
  gap: 4px;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--bg);
  font-size: 14px;
}
.note p {
  margin: 0;
  color: var(--mute);
}
.actions {
  display: flex;
  gap: 8px;
}
.btn {
  flex: 1;
  display: inline-grid;
  place-items: center;
  min-height: 48px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  color: var(--ink);
  font-size: 14px;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}
.btn.primary {
  margin-top: 8px;
  border-color: var(--on);
  background: var(--on);
  color: var(--on-fg);
}
.btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.btn:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
</style>
