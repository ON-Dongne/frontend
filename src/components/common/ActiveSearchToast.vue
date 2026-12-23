<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSearchStore } from '@/stores/search'
import { useUserStore } from '@/stores/user'
import { personLabel } from '@/utils/format'
import { openScreen } from '@/utils/navigation'

const route = useRoute()
const router = useRouter()
const search = useSearchStore()
const user = useUserStore()

const now = ref(Date.now())
let timerId = null

function syncTimer(active) {
  if (active && timerId === null) {
    now.value = Date.now()
    timerId = setInterval(() => {
      now.value = Date.now()
    }, 1000)
  } else if (!active && timerId !== null) {
    clearInterval(timerId)
    timerId = null
  }
}

watch(
  () => search.isSearching,
  (active) => syncTimer(active),
  { immediate: true },
)

onBeforeUnmount(() => syncTimer(false))

const visible = computed(
  () => search.isSearching && !route.meta.hideSearchToast && !user.loginSheetOpen,
)

const isTabRoute = computed(() => Boolean(route.meta.tab))

const elapsedLabel = computed(() => {
  const started = search.session?.startedAt
  if (!started) return '00:00'
  const sec = Math.max(0, Math.floor((now.value - new Date(started).getTime()) / 1000))
  const m = String(Math.floor(sec / 60)).padStart(2, '0')
  const s = String(sec % 60).padStart(2, '0')
  return `${m}:${s}`
})

const distanceLabel = computed(() => {
  const m = Number(search.session?.distanceM ?? 0)
  if (m >= 1000) return `${(m / 1000).toFixed(2)}km`
  return `${m}m`
})

const targetLabel = computed(() => {
  if (search.alertSummary?.missingPerson) {
    return personLabel(search.alertSummary.missingPerson)
  }
  if (search.alertSummary?.lastSeenAddr) return search.alertSummary.lastSeenAddr
  const id = search.session?.alertId ?? search.alertId
  return `경보 #${id}`
})

function returnToSearching() {
  const id = search.session?.alertId ?? search.alertId
  openScreen(router, { name: 'searching', params: { id } })
}
</script>

<template>
  <button
    v-if="visible"
    type="button"
    class="search-bar"
    :class="isTabRoute ? 'above-tab' : 'below-header'"
    role="status"
    aria-live="polite"
    @click="returnToSearching"
  >
    <span class="badge"><span class="dot" aria-hidden="true"></span>수색 중</span>
    <span class="summary">{{ targetLabel }} / {{ elapsedLabel }} / {{ distanceLabel }}</span>
    <span class="go">돌아가기 &gt;</span>
  </button>
</template>

<style scoped>
.search-bar {
  position: fixed;
  left: 50%;
  transform: translateX(-50%);
  width: calc(min(100vw, 480px) - 24px);
  min-height: 48px;
  z-index: var(--z-search-bar);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 14px;
  border: 1px solid var(--search-bar-border);
  border-radius: var(--radius);
  background: var(--search-bar-bg);
  color: var(--search-bar-ink);
  font-size: 13px;
  cursor: pointer;
  box-shadow: var(--shadow-float);
}
.above-tab {
  bottom: calc(var(--bottom-nav-height) + 12px + env(safe-area-inset-bottom, 0px));
}
.below-header {
  top: max(10px, env(safe-area-inset-top, 0px));
}
.badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--accent);
  font-weight: 700;
  white-space: nowrap;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent);
}
.summary {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
  font-variant-numeric: tabular-nums;
}
.go {
  font-weight: 700;
  white-space: nowrap;
  color: var(--search-bar-sub);
}
</style>
