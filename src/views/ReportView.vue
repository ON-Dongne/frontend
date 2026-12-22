<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getAlert } from '@/api/alerts'
import { createReport } from '@/api/reports'
import { requestPermissionAndLocate } from '@/composables/useGeolocation'
import { useSearchStore } from '@/stores/search'
import { addressOf } from '@/utils/kakaoMap'
import { clockTime } from '@/utils/format'
import KakaoMap from '@/components/common/KakaoMap.vue'
import AppButton from '@/components/common/AppButton.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import StatePanel from '@/components/common/StatePanel.vue'
import Safety112Sheet from '@/components/alert/Safety112Sheet.vue'

const DEFAULT_MAP_CENTER = { lat: 37.5006, lng: 127.0364 }
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const ALLOWED_EXT = /\.(?:jpe?g|png|webp)$/i
const MAX_PHOTO_BYTES = 5 * 1024 * 1024

const route = useRoute()
const router = useRouter()
const search = useSearchStore()

const alertId = computed(() => Number(route.params.id))
const alert = ref(null)
const alertLoading = ref(true)
const releasedNotice = ref(false)

const seenAt = ref(new Date())
const coords = ref(null)
const addressText = ref('')
const locationStatus = ref('확인 중…')
const locationFailed = ref(false)

const photoFile = ref(null)
const photoName = ref('')
const photoError = ref('')
const photoUploadFailed = ref(false)

const memo = ref('')
const msg = ref('')
const msgIsError = ref(false)
const sending = ref(false)
const safetySheetOpen = ref(false)

const isTest = computed(() =>
  alert.value ? Boolean(alert.value.isTest || alert.value.source === 'TEST') : true,
)
const sourceLabel = computed(() => alert.value?.sourceLabel ?? '')

const mapCenter = computed(() => {
  if (coords.value) return coords.value
  if (alert.value?.lastSeenLat != null && alert.value?.lastSeenLng != null) {
    return { lat: alert.value.lastSeenLat, lng: alert.value.lastSeenLng }
  }
  return DEFAULT_MAP_CENTER
})

const mapMarkers = computed(() => {
  const list = []
  if (alert.value?.lastSeenLat != null && alert.value?.lastSeenLng != null) {
    list.push({
      lat: alert.value.lastSeenLat,
      lng: alert.value.lastSeenLng,
      type: 'alert',
    })
  }
  if (coords.value) {
    list.push({ ...coords.value, type: 'me' })
  }
  return list
})

async function updateAddress(point) {
  try {
    const addr = await addressOf(point)
    addressText.value = addr || ''
  } catch {
    addressText.value = ''
  }
}

async function initLocationOneShot() {
  locationStatus.value = '현재 위치를 한 번 확인하는 중…'
  locationFailed.value = false
  const loc = await requestPermissionAndLocate(5000)
  if (!loc.ok || !loc.point) {
    coords.value = null
    addressText.value = ''
    locationFailed.value = true
    locationStatus.value = '지도에서 목격 지점을 직접 눌러 선택해 주세요'
    return
  }
  coords.value = { lat: loc.point.lat, lng: loc.point.lng }
  locationFailed.value = false
  locationStatus.value = '현재 위치를 자동 입력했어요 (지도를 눌러 조정 가능)'
  await updateAddress(coords.value)
}

async function onPickCoords(point) {
  if (!point || point.lat == null || point.lng == null) return
  coords.value = { lat: point.lat, lng: point.lng }
  locationFailed.value = false
  locationStatus.value = '선택한 목격 위치로 조정했어요'
  msg.value = ''
  await updateAddress(coords.value)
}

function clearPhoto() {
  photoFile.value = null
  photoName.value = ''
  photoError.value = ''
  photoUploadFailed.value = false
}

function onPhotoChange(event) {
  const file = event.target.files?.[0]
  if (!file) return
  photoError.value = ''
  photoUploadFailed.value = false

  const typeValid = file.type ? ALLOWED_TYPES.has(file.type) : ALLOWED_EXT.test(file.name)
  if (!typeValid) {
    photoFile.value = null
    photoName.value = ''
    photoError.value = 'jpg, png, webp 사진만 첨부할 수 있어요.'
    photoUploadFailed.value = true
    event.target.value = ''
    return
  }
  if (file.size > MAX_PHOTO_BYTES) {
    photoFile.value = null
    photoName.value = ''
    photoError.value = '사진 크기는 5MB 이하만 첨부할 수 있어요.'
    photoUploadFailed.value = true
    event.target.value = ''
    return
  }

  photoFile.value = file
  photoName.value = file.name
}

async function submitReport({ withoutPhoto = false } = {}) {
  if (sending.value) return
  const trimmed = memo.value.trim()
  if (!trimmed) {
    msgIsError.value = true
    msg.value = '본 내용을 한 줄이라도 적어주세요.'
    return
  }
  if (!coords.value) {
    msgIsError.value = true
    msg.value = '지도에서 목격 지점을 직접 눌러 선택해 주세요.'
    return
  }

  sending.value = true
  msg.value = ''
  msgIsError.value = false
  if (withoutPhoto) {
    photoUploadFailed.value = false
  }

  const fileToSend = withoutPhoto ? null : photoFile.value
  try {
    await createReport(
      alertId.value,
      {
        memo: trimmed,
        lat: coords.value.lat,
        lng: coords.value.lng,
        seenAt: seenAt.value.toISOString(),
      },
      fileToSend,
      { suppressToast: Boolean(fileToSend) },
    )
    msgIsError.value = false
    msg.value = '제보가 접수되었어요.'
    memo.value = ''
    clearPhoto()
    safetySheetOpen.value = true
  } catch (err) {
    if (err?.code === 'ALERT_RELEASED' || err?.code === 'ALERT_NOT_FOUND' || err?.status === 404) {
      search.handleAlertReleased(alertId.value)
      releasedNotice.value = true
      return
    }
    msgIsError.value = true
    if (fileToSend) {
      photoUploadFailed.value = true
      msg.value =
        err?.message ||
        '사진 전송에 실패했어요. 메모와 위치를 먼저 보내면 빠르게 전달됩니다.'
    } else {
      msg.value = err?.message || '제보 전송에 실패했어요. 다시 시도해 주세요.'
    }
  } finally {
    sending.value = false
  }
}

async function loadInitial() {
  alertLoading.value = true
  releasedNotice.value = false
  if (search.releasedAlertIds.has(alertId.value)) {
    releasedNotice.value = true
    alertLoading.value = false
    return
  }
  try {
    const data = await getAlert(alertId.value)
    if (!data || data.status !== 'ACTIVE') {
      search.handleAlertReleased(alertId.value)
      releasedNotice.value = true
      return
    }
    alert.value = data
    seenAt.value = new Date()
    await initLocationOneShot()
  } catch {
    await initLocationOneShot()
  } finally {
    alertLoading.value = false
  }
}

onMounted(loadInitial)
</script>

<template>
  <PageHeader title="목격 제보하기" show-back @back="router.back()" />

  <StatePanel v-if="alertLoading" variant="loading" title="제보 화면을 준비하는 중…" />

  <StatePanel
    v-else-if="releasedNotice"
    variant="notice"
    heading-tag="h1"
    title="종료된 경보입니다"
    description="경보가 해제되어 목격 제보를 더 이상 받지 않습니다."
  >
    <AppButton variant="on" @click="router.replace({ name: 'home' })">
      홈으로 돌아가기
    </AppButton>
  </StatePanel>

  <div v-else class="report-form">
    <p class="safety-banner" role="alert">
      직접 접촉하거나 뒤쫓지 마세요. 안전한 거리에서 관찰한 내용만 남겨 주세요.
    </p>

    <section class="field">
      <div class="field-head">
        <span class="field-label">목격 위치</span>
        <span class="sub">{{ clockTime(seenAt) }} 자동 입력</span>
      </div>
      <p class="loc-hint" :class="{ warn: locationFailed }">
        {{ addressText ? `${addressText} (${locationStatus})` : locationStatus }}
      </p>
      <KakaoMap
        :center="mapCenter"
        :level="4"
        :height="200"
        :markers="mapMarkers"
        label="지도를 눌러 위치 조정"
        @pick="onPickCoords"
      >
        <p class="map-fallback">지도를 불러오지 못했어요. 위치 권한 허용 시 현재 좌표로 전송됩니다.</p>
      </KakaoMap>
    </section>

    <section class="field">
      <label for="report-memo" class="field-label">무엇을 보셨나요? (필수)</label>
      <textarea
        id="report-memo"
        v-model="memo"
        maxlength="1000"
        placeholder="예: 회색 점퍼를 입은 분이 버스정류장 쪽으로 이동하는 모습을 보았습니다."
        @input="msg = ''"
      ></textarea>
    </section>

    <section class="field">
      <span class="field-label">사진 첨부 (선택, jpg/png/webp, 최대 5MB)</span>
      <div class="photo-row">
        <label class="upload-btn">
          {{ photoName || '사진 선택하기' }}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            @change="onPhotoChange"
          />
        </label>
        <button
          v-if="photoName"
          type="button"
          class="clear-photo-btn"
          @click="clearPhoto"
        >
          제거
        </button>
      </div>
      <p v-if="photoError" class="inline-err" role="status">{{ photoError }}</p>
    </section>

    <div v-if="photoUploadFailed" class="fallback-box" role="status">
      <p class="fallback-title">사진 첨부 없이 바로 보낼 수 있어요</p>
      <AppButton
        variant="on"
        :disabled="sending"
        @click="submitReport({ withoutPhoto: true })"
      >
        메모와 위치만 먼저 보내기
      </AppButton>
    </div>

    <p v-if="msg" class="msg" :class="msgIsError ? 'err' : 'ok'" aria-live="polite">
      {{ msg }}
    </p>

    <AppButton variant="on" :disabled="sending" @click="submitReport({ withoutPhoto: false })">
      {{ sending ? '제보 보내는 중…' : '제보 보내기' }}
    </AppButton>

    <AppButton variant="ghost" class="call-btn" @click="safetySheetOpen = true">
      112 신고 연결 (안전 안내)
    </AppButton>

    <Safety112Sheet
      :open="safetySheetOpen"
      :is-test="isTest"
      :source-label="sourceLabel"
      @close="safetySheetOpen = false"
    />
  </div>
</template>

<style scoped>
.report-form {
  display: grid;
  gap: 14px;
}
.safety-banner {
  margin: 0;
  padding: 12px;
  border-radius: var(--radius);
  background: var(--alert-red-bg);
  color: var(--alert-red);
  font-size: 14px;
  font-weight: 700;
  line-height: 1.45;
}
.field {
  display: grid;
  gap: 6px;
}
.field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.field-label {
  font-size: 14px;
  font-weight: 700;
}
.loc-hint {
  margin: 0;
  font-size: 13px;
  color: var(--mute);
  overflow-wrap: anywhere;
}
.loc-hint.warn {
  color: var(--go);
  font-weight: 600;
}
.map-fallback {
  margin: 0;
  font-size: 12px;
  color: var(--mute);
  text-align: center;
}
textarea {
  width: 100%;
  min-height: 96px;
  padding: 10px 12px;
  font-size: 16px;
  line-height: 1.45;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  color: var(--ink);
  box-sizing: border-box;
}
textarea:focus {
  outline: 2px solid var(--on);
  outline-offset: 1px;
}
.photo-row {
  display: flex;
  gap: 8px;
  align-items: stretch;
}
.upload-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: var(--tap);
  padding: 8px 12px;
  border: 1.5px dashed var(--line);
  border-radius: var(--radius);
  color: var(--mute);
  font-size: 14px;
  cursor: pointer;
  overflow-wrap: anywhere;
}
.clear-photo-btn {
  min-width: 64px;
  min-height: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg);
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.inline-err {
  margin: 0;
  font-size: 13px;
  color: var(--danger);
}
.fallback-box {
  padding: 12px;
  border: 1px solid var(--go);
  border-radius: var(--radius);
  background: var(--gobg);
}
.fallback-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--go);
}
.msg {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}
.err {
  color: var(--danger);
}
.ok {
  color: var(--ok);
}
.call-btn {
  margin-top: 0;
  border: 1px solid var(--line);
}
</style>
