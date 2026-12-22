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
import AppButton from '@/components/common/AppButton.vue'
import LocationPermissionSheet from '@/components/search/LocationPermissionSheet.vue'

const props = defineProps({
  alertId: { type: [Number, String], required: true },
  initialAlert: { type: Object, default: null },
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
const permSheetOpen = ref(false)
const permReason = ref('DENIED')
const permMessage = ref('')

const numericAlertId = computed(() => Number(props.alertId))
const isSearchingThis = computed(
  () => search.isSearching && Number(search.session?.alertId) === numericAlertId.value,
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
    await router.push({ name: 'searching', params: { id: numericAlertId.value } })
    return
  }

  if (!user.isAuthenticated) {
    savePendingAction({
      type: 'START_SEARCH',
      alertId: numericAlertId.value,
      to: route.fullPath,
    })
    user.openLoginSheet('수색에 참여하려면 로그인이 필요합니다.')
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

    const loc = await requestPermissionAndLocate()
    if (!loc.ok) {
      permReason.value = loc.reason
      permMessage.value = loc.message
      permSheetOpen.value = true
      return
    }

    const sessionData = await startOrResumeSearch(numericAlertId.value)
    await tracker.startSessionTracking(sessionData, latest, loc.point)
    await router.push({ name: 'searching', params: { id: numericAlertId.value } })
  } catch (err) {
    if (err?.code === 'ALREADY_SEARCHING') {
      const active = await search.restoreActiveSession()
      // 복구에 실패하면 엉뚱한 경보 번호를 보이지 않고 토스트만 남긴다
      conflictAlertId.value = active?.alertId ? Number(active.alertId) : null
      toast.show('이미 다른 경보를 수색 중입니다.', 'info')
    } else if (err?.code === 'ALERT_NOT_JOINABLE') {
      // 숨긴 수집 경보: 상세는 그대로 보이고 새 참여만 막힌다. 해제로 처리하지 않는다 (003 FR-018a)
      toast.show('현재 새 참여를 받지 않는 경보입니다.', 'info')
    } else if (err?.code === 'ALERT_NOT_FOUND' || err?.code === 'ALERT_RELEASED') {
      search.handleAlertReleased(numericAlertId.value)
      toast.show('종료되었거나 해제된 경보입니다.', 'info')
      emit('alert-released', numericAlertId.value)
    } else {
      toast.show(err?.message || '수색을 시작하지 못했습니다.', 'error')
    }
  } finally {
    busy.value = false
  }
}

async function retryLocation() {
  permSheetOpen.value = false
  await handleJoin()
}

function consumePendingStartIfReady() {
  if (!user.isAuthenticated) return
  if (Number(user.pendingStartAlertId) !== numericAlertId.value) return
  user.pendingStartAlertId = null
  handleJoin()
}

onMounted(consumePendingStartIfReady)
// 다른 경보로 바뀌면 이전 경보에서 받은 충돌 안내를 지운다
watch(
  () => props.alertId,
  () => {
    conflictAlertId.value = null
  },
)
watch(() => [user.isAuthenticated, user.pendingStartAlertId, props.alertId], consumePendingStartIfReady)
</script>

<template>
  <div class="join-wrap">
    <div v-if="activeOtherAlertId != null" class="conflict-box">
      <p class="conflict-msg">이미 경보 #{{ activeOtherAlertId }} 수색에 참여 중입니다.</p>
      <AppButton
        variant="ghost"
        @click="router.push({ name: 'searching', params: { id: activeOtherAlertId } })"
      >
        진행 중인 수색으로 이동
      </AppButton>
    </div>

    <AppButton variant="on" :disabled="busy" @click="handleJoin">
      {{ isSearchingThis ? '수색 이어하기' : busy ? '위치 확인 중…' : '수색 참여하기' }}
    </AppButton>

    <LocationPermissionSheet
      :open="permSheetOpen"
      :reason="permReason"
      :message="permMessage"
      @close="permSheetOpen = false"
      @retry="retryLocation"
    />
  </div>
</template>

<style scoped>
.join-wrap {
  width: 100%;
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
</style>
