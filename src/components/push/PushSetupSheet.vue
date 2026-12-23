<script setup>
// 동네와 거리 고르기, 바꾸기, 끄기 (007 FR-003, FR-004, FR-006). 위치는 시민이 누르거나 이미 허용한 때만 쓴다
import { computed, onMounted, ref } from 'vue'
import { usePushAlerts } from '@/composables/usePushAlerts'
import { useGeolocation } from '@/composables/useGeolocation'
import { findRegions, regionAt } from '@/utils/region'
import ModalSheet from '@/components/common/ModalSheet.vue'
import AppButton from '@/components/common/AppButton.vue'
import KakaoMap from '@/components/common/KakaoMap.vue'
import LoadingLabel from '@/components/common/LoadingLabel.vue'
import RadiusPicker from '@/components/common/RadiusPicker.vue'

const NO_REGION = '지금은 동네를 확인할 수 없어요. 잠시 뒤 다시 눌러 주세요.'
const NOTES = {
  DISMISSED: '휴대폰이 알림을 보내도 되는지 물으면 허용을 눌러 주세요.',
  UNAVAILABLE: '지금은 알림을 켤 수 없어요. 잠시 뒤 다시 눌러 주세요.',
  PUSH_SERVICE_NOT_ALLOWED: '이 브라우저에서는 알림을 받을 수 없어요.',
  TOO_MANY_REQUESTS: '잠시 뒤 다시 시도해 주세요.',
  NETWORK_ERROR: '인터넷 연결을 확인해 주세요.',
}

const { state, place, turnOn, change, turnOff, showSheet, closeSheet } = usePushAlerts()
const { coords, denied, locate } = useGeolocation()

const changing = state.value === 'ON'
const region = ref(
  changing
    ? { code: place.value.regionCode, name: place.value.regionName, short: place.value.short }
    : null,
)
const radiusKm = ref(changing ? place.value.radiusKm : 2)
const picking = ref(!changing)
const query = ref('')
const found = ref(null) // 찾은 목록. 아직 안 찾았으면 null
const busy = ref('') // locate, search, save, off
const note = ref('')

// 고른 거리의 원이 작은 지도에 다 들어오는 확대 수준
const LEVELS = { 1: 7, 2: 8, 3: 9, 5: 10 }
const center = computed(() =>
  region.value?.lat ? { lat: region.value.lat, lng: region.value.lng } : null,
)
const markers = computed(() => (center.value ? [{ ...center.value, type: 'me' }] : []))

async function run(name, task) {
  if (busy.value) return
  busy.value = name
  note.value = ''
  try {
    await task()
  } finally {
    busy.value = ''
  }
}

function pick(next) {
  region.value = next
  picking.value = false
  found.value = null
  query.value = ''
  note.value = ''
}

const findHere = () =>
  run('locate', async () => {
    await locate()
    if (denied.value) {
      note.value = '위치를 확인하지 못했어요. 동 이름으로 찾아 주세요.'
      return
    }
    try {
      const here = await regionAt(coords.value)
      if (here) pick(here)
      else note.value = '이 위치의 동네를 찾지 못했어요. 동 이름으로 찾아 주세요.'
    } catch {
      note.value = NO_REGION
    }
  })

const search = () =>
  run('search', async () => {
    try {
      found.value = await findRegions(query.value)
    } catch {
      found.value = null
      note.value = NO_REGION
    }
  })

// 아이폰은 누른 동작에서 권한 창이 바로 이어져야 해서 turnOn 앞에 기다리는 일을 두지 않는다
const save = () =>
  run('save', async () => {
    try {
      await (changing ? change : turnOn)(region.value, radiusKm.value)
      closeSheet()
    } catch (err) {
      if (err.code === 'BLOCKED') showSheet('blocked')
      else note.value = NOTES[err.code] ?? NO_REGION
    }
  })

const stop = () =>
  run('off', async () => {
    await turnOff()
    closeSheet()
  })

onMounted(async () => {
  if (changing) {
    // 지도에 보일 가운데 지점. 못 찾으면 지도만 빠진다
    const same = await findRegions(region.value.name).catch(() => [])
    const match = same.find((r) => r.code === region.value?.code)
    if (match) region.value = match
    return
  }
  const allowed = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null)
  if (allowed?.state === 'granted') findHere()
})
</script>

<template>
  <ModalSheet open label="우리 동네 알림" @close="closeSheet">
    <div class="head">
      <h2>{{ changing ? '우리 동네 알림' : '어느 동네 소식을 받을까요?' }}</h2>
      <button type="button" class="close-btn" @click="closeSheet">닫기</button>
    </div>

    <template v-if="picking">
      <button
        type="button"
        class="here"
        :disabled="!!busy"
        :aria-busy="busy === 'locate'"
        @click="findHere"
      >
        <LoadingLabel :loading="busy === 'locate'" text="위치를 확인하는 중"
          >지금 위치로 찾기</LoadingLabel
        >
      </button>
      <form class="search" role="search" @submit.prevent="search">
        <input
          v-model="query"
          type="search"
          enterkeyhint="search"
          autocomplete="off"
          maxlength="40"
          aria-label="동 이름"
          placeholder="동 이름으로 찾기 (예: 역삼동)"
        />
        <button type="submit" :disabled="!!busy || !query.trim()" :aria-busy="busy === 'search'">
          <LoadingLabel :loading="busy === 'search'" text="찾는 중">찾기</LoadingLabel>
        </button>
      </form>
      <ul v-if="found?.length" class="found" aria-label="찾은 동네">
        <li v-for="r in found" :key="r.code">
          <button type="button" @click="pick(r)">{{ r.name }}</button>
        </li>
      </ul>
      <p v-else-if="found" class="sub" role="status">
        그런 동네를 찾지 못했어요. 동, 읍, 면 이름으로 찾아 주세요.
      </p>
      <p v-if="note" class="err-msg" role="alert">{{ note }}</p>
      <p class="sub promise">고른 동네만 저장하고, 지금 위치는 따라가지 않아요</p>
      <AppButton v-if="region" variant="ghost" @click="picking = false">
        {{ region.short }} 그대로 둘게요
      </AppButton>
      <AppButton v-else variant="ghost" @click="closeSheet">나중에 할게요</AppButton>
    </template>

    <template v-else>
      <KakaoMap
        v-if="center"
        class="map"
        :center="center"
        :level="LEVELS[radiusKm]"
        :circle-km="radiusKm"
        :markers="markers"
        :height="132"
      />
      <div class="place">
        <div>
          <span class="sub">우리 동네</span>
          <b>{{ region.short }}</b>
          <span v-if="region.name !== region.short" class="sub">{{ region.name }}</span>
        </div>
        <button type="button" class="swap" :disabled="!!busy" @click="picking = true">
          바꾸기
        </button>
      </div>
      <p class="sub">알림 받을 거리</p>
      <RadiusPicker v-model="radiusKm" />
      <p class="sub promise">고른 동네만 저장하고, 지금 위치는 따라가지 않아요</p>
      <p v-if="note" class="err-msg" role="alert">{{ note }}</p>
      <AppButton
        variant="on"
        :disabled="!!busy"
        :loading="busy === 'save'"
        loading-text="저장하는 중"
        @click="save"
      >
        {{ changing ? '저장하기' : '알림 켜기' }}
      </AppButton>
      <AppButton
        v-if="changing"
        variant="ghost"
        :disabled="!!busy"
        :loading="busy === 'off'"
        loading-text="끄는 중"
        @click="stop"
      >
        알림 끄기
      </AppButton>
      <AppButton v-else variant="ghost" @click="closeSheet">나중에 할게요</AppButton>
    </template>
  </ModalSheet>
</template>

<style scoped>
.head,
.place {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
h2 {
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
.map {
  margin: 4px 0 12px;
  pointer-events: none;
}
.place {
  margin-bottom: 14px;
}
.place > div {
  display: grid;
}
.place b {
  font-size: 18px;
}
.swap,
.here,
.search button {
  min-height: var(--tap);
  padding: 0 20px;
  border: 0;
  border-radius: 12px;
  background: var(--bg);
  color: var(--ink);
  font-weight: 700;
  cursor: pointer;
}
.swap {
  flex: none;
}
.here {
  width: 100%;
  min-height: 50px;
  margin-top: 4px;
  background: var(--onbg);
  color: var(--on-ink);
}
.search {
  display: flex;
  gap: 8px;
  margin: 10px 0;
}
.search input {
  flex: 1;
  min-height: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
}
.search button {
  flex: none;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.found {
  max-height: 236px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}
.found button {
  width: 100%;
  min-height: 48px;
  padding: 8px 4px;
  border: 0;
  border-bottom: 1px solid var(--line);
  background: none;
  text-align: left;
  cursor: pointer;
}
.promise {
  margin: 10px 0 4px;
}
button:focus-visible,
input:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
</style>
