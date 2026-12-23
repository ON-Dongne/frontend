<script setup>
// 수색 현황에서 볼 경보를 바꾸는 목록 (002 FR-007). 내 주변과 전국을 나눠 보인다
import { ref, computed, watch } from 'vue'
import { getAlerts } from '@/api/alerts'
import { getFootprintAlertIds } from '@/api/density'
import { useGeolocation } from '@/composables/useGeolocation'
import { useUserStore } from '@/stores/user'
import { distanceText, personLabel } from '@/utils/format'
import ModalSheet from '@/components/common/ModalSheet.vue'
import AppButton from '@/components/common/AppButton.vue'
import PersonPhoto from '@/components/alert/PersonPhoto.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  // 전국의 진행 중 경보. 해제를 확인한 경보는 이미 빠져 있다
  alerts: { type: Array, required: true },
  selectedId: { type: Number, default: null },
})
const emit = defineEmits(['close', 'choose'])

const user = useUserStore()
const { coords, denied, locate } = useGeolocation()

const tab = ref('all')
const distances = ref(null) // 경보 번호별 거리(km). 위치를 모르면 null
const locating = ref(false)
const note = ref('')
const walkedIds = ref(null) // 발길이 있는 경보 번호. 조회하지 못하면 null이고 아무 말도 하지 않는다

// 거리는 서버가 준 값을 쓰고, 목록은 해제를 걸러 낸 전국 목록에서만 고른다
const nearby = computed(() =>
  distances.value
    ? props.alerts
        .filter((a) => distances.value.has(a.alertId))
        .toSorted((a, b) => distances.value.get(a.alertId) - distances.value.get(b.alertId))
    : [],
)
const rows = computed(() => (tab.value === 'near' ? nearby.value : props.alerts))

const placeText = (a) =>
  [
    a.lastSeenAddr || '목격 위치 미상',
    distances.value?.has(a.alertId) && distanceText(distances.value.get(a.alertId)),
  ]
    .filter(Boolean)
    .join(' · ')

async function loadNearby() {
  if (locating.value) return
  locating.value = true
  note.value = ''
  try {
    await locate()
    if (denied.value) {
      note.value = '위치를 켜면 내 주변 경보만 볼 수 있어요.'
      return
    }
    const list = await getAlerts({ ...coords.value, radiusKm: user.radiusKm })
    distances.value = new Map(
      (list ?? []).filter((a) => a.distanceKm != null).map((a) => [a.alertId, a.distanceKm]),
    )
  } catch {
    note.value = '주변 경보를 불러오지 못했어요.'
  } finally {
    locating.value = false
  }
}

async function loadWalked() {
  try {
    const res = await getFootprintAlertIds({ suppressToast: true })
    walkedIds.value = new Set(res?.alertIds ?? [])
  } catch {
    walkedIds.value = null
  }
}

function showNear() {
  tab.value = 'near'
  if (!distances.value) loadNearby()
}

// 위치를 이미 허용한 사람에게만 바로 주변을 보인다. 목록을 열었다고 허용을 묻지 않는다
async function locationAllowed() {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted'
  } catch {
    return false
  }
}

watch(
  () => props.open,
  async (open) => {
    if (!open) return
    loadWalked()
    if (!(await locationAllowed())) return
    await loadNearby()
    if (nearby.value.length) tab.value = 'near'
  },
)
</script>

<template>
  <ModalSheet :open="open" label="경보 바꾸기" @close="emit('close')">
    <div class="head">
      <h2>어느 경보를 볼까요?</h2>
      <button type="button" @click="emit('close')">닫기</button>
    </div>
    <div class="tabs" role="group" aria-label="경보 범위">
      <button type="button" :aria-pressed="tab === 'near'" @click="showNear">
        내 주변{{ distances ? ` ${nearby.length}` : '' }}
      </button>
      <button type="button" :aria-pressed="tab === 'all'" @click="tab = 'all'">
        전국 {{ alerts.length }}
      </button>
    </div>

    <div v-if="tab === 'near' && !nearby.length" class="empty" role="status">
      <p v-if="locating">위치를 확인하는 중이에요</p>
      <template v-else-if="note">
        <p>{{ note }}</p>
        <AppButton variant="ghost" @click="loadNearby">다시 확인</AppButton>
      </template>
      <p v-else>반경 {{ user.radiusKm }}km 안에는 경보가 없어요</p>
    </div>
    <ul v-else class="list">
      <li v-for="a in rows" :key="a.alertId">
        <button
          type="button"
          :aria-current="selectedId === a.alertId || undefined"
          @click="emit('choose', a.alertId)"
        >
          <PersonPhoto class="photo" :url="a.missingPerson?.photoUrl" />
          <span>
            <b>{{ personLabel(a.missingPerson) }}</b>
            <small>{{ placeText(a) }}</small>
            <template v-if="walkedIds">
              {{ walkedIds.has(a.alertId) ? '발길 있음' : '아직 발길 없음' }}
            </template>
          </span>
          <em v-if="selectedId === a.alertId">보는 중</em>
          <i v-else aria-hidden="true">›</i>
        </button>
      </li>
    </ul>
  </ModalSheet>
</template>

<style scoped>
button {
  border: 0;
  background: transparent;
  cursor: pointer;
}
button:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: -2px;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
h2 {
  margin: 0;
  font-size: 18px;
}
.head button {
  min-width: var(--tap);
  min-height: var(--tap);
  padding: 0;
  color: var(--mute);
  font-size: 14px;
}
.tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  margin-top: 6px;
  padding: 4px;
  border-radius: var(--radius);
  background: var(--bg);
}
.tabs button {
  min-height: var(--tap);
  border-radius: 10px;
  color: var(--ink);
  font-size: 15px;
}
.tabs [aria-pressed='true'] {
  background: var(--card);
  font-weight: 700;
}
.empty {
  padding: 24px 0 8px;
  text-align: center;
}
.empty p {
  margin: 0;
}
.list {
  margin: 10px 0 0;
  padding: 0;
  border-top: 1px solid var(--line);
  list-style: none;
}
.list button {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
  font-size: 14px;
  text-align: left;
  overflow-wrap: anywhere;
}
.photo {
  width: 56px;
  height: 56px;
}
.list span {
  flex: 1;
}
.list b,
.list small {
  display: block;
}
.list b {
  font-size: 15px;
}
.list small {
  color: var(--mute);
  font-size: 13px;
}
em {
  flex: none;
  color: var(--brand);
  font-size: 13px;
  font-style: normal;
  font-weight: 700;
}
i {
  color: var(--mute);
  font-size: 22px;
  font-style: normal;
}
</style>
