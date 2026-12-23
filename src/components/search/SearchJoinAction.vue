<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getAlert } from '@/api/alerts'
import { startOrResumeSearch } from '@/api/searches'
import { requestPermissionAndLocate } from '@/composables/useGeolocation'
import { useSearchTracker } from '@/composables/useSearchTracker'
import { useUserStore } from '@/stores/user'
import { useSearchStore } from '@/stores/search'
import { useToastStore } from '@/stores/toast'
import { savePendingAction } from '@/utils/pendingAction'
import { goRoot, openScreen } from '@/utils/navigation'
import AppButton from '@/components/common/AppButton.vue'
import LocationPermissionSheet from '@/components/search/LocationPermissionSheet.vue'

const props = defineProps({
  alertId: { type: [Number, String], required: true },
  initialAlert: { type: Object, default: null },
  label: { type: String, default: '수색 참여하기' },
  // side 자리에 더 중요한 버튼이 있을 때 참여 버튼을 작게 둔다
  secondary: { type: Boolean, default: false },
})
const emit = defineEmits(['alert-released'])

const route = useRoute()
const router = useRouter()
const user = useUserStore()
const search = useSearchStore()
const toast = useToastStore()
const tracker = useSearchTracker()

const busy = ref(false)
const conflictAlertId = ref(null)
const notJoinable = ref(false)
const permSheetOpen = ref(false)
const permReason = ref('DENIED')
const permMessage = ref('')

const numericAlertId = computed(() => Number(props.alertId))
const isSearchingThis = computed(
  () => search.isSearching && Number(search.session?.alertId) === numericAlertId.value,
)
const isJoinBlocked = computed(
  () => !isSearchingThis.value && (props.initialAlert?.joinable === false || notJoinable.value),
)
const activeOtherAlertId = computed(() => {
  if (conflictAlertId.value != null) return conflictAlertId.value
  if (search.isSearching && Number(search.session?.alertId) !== numericAlertId.value) {
    return Number(search.session.alertId)
  }
  return null
})

async function handleJoin() {
  if (busy.value) return
  if (isSearchingThis.value) {
    await openScreen(router, { name: 'searching', params: { id: numericAlertId.value } })
    return
  }

  if (isJoinBlocked.value) {
    toast.show('현재 새 참여를 받지 않는 경보입니다.', 'info')
    return
  }

  if (!user.isAuthenticated) {
    savePendingAction({
      type: 'START_SEARCH',
      alertId: numericAlertId.value,
      to: route.fullPath,
    })
    user.openLoginSheet('수색하려면 로그인해 주세요')
    return
  }

  if (activeOtherAlertId.value != null) {
    toast.show('이미 다른 경보를 수색 중입니다.', 'info')
    return
  }

  busy.value = true
  conflictAlertId.value = null
  try {
    const latest = await getAlert(numericAlertId.value)
    if (!latest || latest.status !== 'ACTIVE') {
      search.handleAlertReleased(numericAlertId.value)
      toast.show('종료되었거나 해제된 경보입니다.', 'info')
      emit('alert-released', numericAlertId.value)
      return
    }
    if (!isSearchingThis.value && latest.joinable === false) {
      notJoinable.value = true
      toast.show('현재 새 참여를 받지 않는 경보입니다.', 'info')
      return
    }

    const loc = await requestPermissionAndLocate()
    if (!loc.ok) {
      permReason.value = loc.reason
      permMessage.value = loc.message
      permSheetOpen.value = true
      return
    }

    const sessionData = await startOrResumeSearch(numericAlertId.value)
    await tracker.startSessionTracking(sessionData, latest, loc.point)
    await openScreen(router, { name: 'searching', params: { id: numericAlertId.value } })
  } catch (err) {
    if (err?.code === 'ALREADY_SEARCHING') {
      const active = await search.restoreActiveSession()
      // 복구에 실패하면 엉뚱한 경보 번호를 보이지 않고 토스트만 남긴다
      conflictAlertId.value = active?.alertId ? Number(active.alertId) : null
      toast.show('이미 다른 경보를 수색 중입니다.', 'info')
    } else if (err?.code === 'ALERT_NOT_FOUND' || err?.code === 'ALERT_RELEASED') {
      search.handleAlertReleased(numericAlertId.value)
      toast.show('종료되었거나 해제된 경보입니다.', 'info')
      emit('alert-released', numericAlertId.value)
    } else if (err?.code === 'ALERT_NOT_JOINABLE') {
      notJoinable.value = true
      toast.show('현재 새 참여를 받지 않는 경보입니다.', 'info')
    } else {
      toast.show(err?.message || '수색을 시작하지 못했습니다.', 'error')
    }
  } finally {
    busy.value = false
  }
}

async function retryLocation() {
  if (permReason.value !== 'DENIED') {
    permSheetOpen.value = false
    await handleJoin()
    return
  }
  // 바꾼 위치 설정은 새로 고쳐야 적용되는 브라우저가 있다. 연 뒤 App.vue가 시작을 한 번만 잇는다
  busy.value = true
  const to =
    route.name === 'status'
      ? { name: 'status', query: { alertId: String(numericAlertId.value) } }
      : route.fullPath
  // 수색 현황에서 고른 경보는 주소에 없을 수 있어 적어 두고 새로 고친다
  await router.replace(to)
  savePendingAction({
    type: 'START_SEARCH',
    alertId: numericAlertId.value,
    to: router.currentRoute.value.fullPath,
    afterReload: true,
  })
  window.location.reload()
}

// 위치를 켜지 않아도 공개 지도는 볼 수 있다
async function viewMapOnly() {
  permSheetOpen.value = false
  if (route.name === 'status') return
  await goRoot(router, { name: 'status', query: { alertId: String(numericAlertId.value) } })
}

function consumePendingStartIfReady() {
  if (!user.isAuthenticated) return
  if (Number(user.pendingStartAlertId) !== numericAlertId.value) return
  user.pendingStartAlertId = null
  handleJoin()
}

onMounted(consumePendingStartIfReady)
// 다른 경보로 바뀌면 이전 경보에서 받은 충돌 안내를 지우고, 참여 가능 여부 변경 시 제한 상태를 초기화한다
watch(
  () => props.alertId,
  () => {
    conflictAlertId.value = null
    notJoinable.value = false
  },
)
watch(
  () => props.initialAlert?.joinable,
  () => {
    notJoinable.value = false
  },
)
watch(() => [user.isAuthenticated, user.pendingStartAlertId, props.alertId], consumePendingStartIfReady)
</script>

<template>
  <div class="join-wrap">
    <div v-if="activeOtherAlertId != null" class="conflict-box">
      <p class="conflict-msg">이미 다른 경보를 수색 중입니다. (경보 #{{ activeOtherAlertId }})</p>
      <AppButton
        variant="ghost"
        @click="openScreen(router, { name: 'searching', params: { id: activeOtherAlertId } })"
      >
        진행 중인 수색으로 이동
      </AppButton>
    </div>

    <p v-if="!isSearchingThis && isJoinBlocked" class="not-joinable-msg" role="status">
      현재 새 참여를 받지 않는 경보입니다.
    </p>

    <!-- side: 참여 버튼 왼쪽에 나란히 두는 버튼 자리 (상세의 112 신고) -->
    <div class="join-row">
      <slot name="side" />
      <AppButton
        :variant="secondary ? 'outline' : 'on'"
        class="join-btn"
        :class="{ secondary }"
        :disabled="busy || (!isSearchingThis && isJoinBlocked)"
        :loading="busy && !isSearchingThis"
        loading-text="위치 확인 중"
        @click="handleJoin"
      >
        {{ isSearchingThis ? '수색 이어하기' : label }}
      </AppButton>
    </div>

    <LocationPermissionSheet
      :open="permSheetOpen"
      :reason="permReason"
      :message="permMessage"
      @close="permSheetOpen = false"
      @retry="retryLocation"
      @view-map="viewMapOnly"
    />
  </div>
</template>

<style scoped>
.join-wrap {
  width: 100%;
}
.join-row {
  display: flex;
  gap: 8px;
}
.join-btn {
  flex: 1;
  min-height: 52px;
  margin-top: 0;
}
.join-btn.secondary {
  flex: 0 0 34%;
}
.conflict-box {
  margin-bottom: 8px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg);
}
.conflict-msg {
  margin: 0 0 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--brand);
}
.not-joinable-msg {
  margin: 0 0 8px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg);
  color: var(--mute);
  font-size: 13px;
  font-weight: 600;
}
</style>
