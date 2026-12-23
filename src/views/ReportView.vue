<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getAlert } from '@/api/alerts'
import { createReport } from '@/api/reports'
import { requestPermissionAndLocate } from '@/composables/useGeolocation'
import { useSearchStore } from '@/stores/search'
import { addressOf } from '@/utils/kakaoMap'
import { clockTime, outfitTexts } from '@/utils/format'
import { closeTo, goRoot, previousPath } from '@/utils/navigation'
import { lastSeenCaption } from '@/utils/coordPrecision'
import KakaoMap from '@/components/common/KakaoMap.vue'
import AppButton from '@/components/common/AppButton.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import StatePanel from '@/components/common/StatePanel.vue'
import PersonPhoto from '@/components/alert/PersonPhoto.vue'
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

// 고른 모습은 메모 글로 합쳐 보낸다. 제보 API의 메모는 필수라 하나는 고르거나 적어야 한다
const SEEN_OPTIONS = [
  { label: '방금', minutes: 0 },
  { label: '10분 전', minutes: 10 },
  { label: '30분 전', minutes: 30 },
]
const LOOK_OPTIONS = ['옷차림이 비슷해요', '혼자 걷고 있어요', '앉아 있어요', '길을 헤매는 것 같아요']
const MEMO_MAX = 900 // 고른 모습을 합쳐도 서버 한도 1000자를 넘지 않는다

const openedAt = ref(new Date())
const minutesAgo = ref(0)
const looks = ref([])
const mapOpen = ref(false)
const seenAt = computed(() => new Date(openedAt.value.getTime() - minutesAgo.value * 60000))
const outfitLine = computed(() => outfitTexts(alert.value).join(' · '))
const fullMemo = computed(() => [looks.value.join(', '), memo.value.trim()].filter(Boolean).join('\n'))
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
const sent = ref(null) // 보낸 제보의 시각·위치·주소. 있으면 완료 화면을 보인다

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

const sentMarkers = computed(() => {
  const list = mapMarkers.value
    .filter((m) => m.type === 'alert')
    .map((m) => ({ ...m, caption: lastSeenCaption(alert.value?.coordPrecision) }))
  if (sent.value) list.push({ ...sent.value.coords, type: 'seen', caption: '제보 위치' })
  return list
})

const isSearchingThis = computed(
  () => search.isSearching && Number(search.session?.alertId) === alertId.value,
)
function leave() {
  const name = isSearchingThis.value ? 'searching' : 'alert-detail'
  closeTo(router, { name, params: { id: alertId.value } })
}
// 로그인하고 바로 들어왔으면 앞이 이 경보 화면이 아니다. 그때는 경보로 보낸다
function back() {
  if (previousPath()?.startsWith(`/alerts/${alertId.value}`)) router.back()
  else leave()
}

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
    mapOpen.value = true
    locationStatus.value = '지도를 눌러 제보 위치를 골라 주세요'
    return
  }
  coords.value = { lat: loc.point.lat, lng: loc.point.lng }
  locationFailed.value = false
  locationStatus.value = '지금 있는 곳'
  await updateAddress(coords.value)
}

async function onPickCoords(point) {
  if (!point || point.lat == null || point.lng == null) return
  coords.value = { lat: point.lat, lng: point.lng }
  locationFailed.value = false
  locationStatus.value = '지도에서 고른 곳'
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
  const text = fullMemo.value
  if (!text) {
    msgIsError.value = true
    msg.value = '어떤 모습이었는지 하나 이상 고르거나 적어 주세요.'
    return
  }
  if (!coords.value) {
    msgIsError.value = true
    mapOpen.value = true
    msg.value = '지도를 눌러 제보 위치를 골라 주세요.'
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
        memo: text,
        lat: coords.value.lat,
        lng: coords.value.lng,
        seenAt: seenAt.value.toISOString(),
      },
      fileToSend,
      { suppressToast: Boolean(fileToSend) },
    )
    msgIsError.value = false
    sent.value = {
      seenAt: seenAt.value,
      address: addressText.value,
      coords: { ...coords.value },
    }
    memo.value = ''
    looks.value = []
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
    openedAt.value = new Date()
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
  <PageHeader v-if="!sent || releasedNotice" title="비슷한 사람 제보하기" show-back @back="back" />

  <StatePanel v-if="alertLoading" variant="loading" title="제보 화면을 준비하고 있어요" />

  <StatePanel
    v-else-if="releasedNotice"
    variant="notice"
    heading-tag="h1"
    title="종료된 경보입니다"
    description="경보가 해제되어 목격 제보를 더 이상 받지 않습니다."
  >
    <AppButton variant="on" @click="goRoot(router, { name: 'home' })">
      홈으로 돌아가기
    </AppButton>
  </StatePanel>

  <section v-else-if="sent" class="sent">
    <button type="button" class="back close" @click="leave">닫기</button>
    <h1 class="ttl" role="status">제보를 보냈어요</h1>
    <p class="sub">
      {{ clockTime(sent.seenAt) }} · {{ sent.address || '지도에서 고른 위치' }}
    </p>
    <KakaoMap class="mt" :center="sent.coords" :level="4" :height="230" :markers="sentMarkers" />
    <p class="still">
      지금도 보인다면 다가가지 말고<br />
      112에 바로 알려 주세요
    </p>
    <div class="actions">
      <AppButton variant="danger" @click="safetySheetOpen = true">112에 전화하기</AppButton>
      <AppButton variant="ghost" @click="leave">
        {{ isSearchingThis ? '수색으로 돌아가기' : '경보로 돌아가기' }}
      </AppButton>
    </div>
  </section>

  <div v-else class="report-form">
    <!-- 첫 문장은 004 FR-011이 정한 그대로 쓴다 -->
    <p class="safety-banner" role="alert">
      직접 접촉하거나 뒤쫓지 마세요.<br />확실하지 않아도 괜찮아요.
    </p>

    <div v-if="outfitLine" class="target">
      <PersonPhoto class="photo" :url="alert?.missingPerson?.photoUrl" />
      <div>
        <span class="sub">찾는 분</span>
        <b>{{ outfitLine }}</b>
      </div>
    </div>

    <section class="field place">
      <div class="field-head">
        <div>
          <span class="sub">제보 위치</span>
          <b v-if="coords">{{ addressText || locationStatus }}</b>
          <b v-else class="warn">{{ locationStatus }}</b>
        </div>
        <button
          type="button"
          class="text-btn"
          :aria-expanded="mapOpen"
          @click="mapOpen = !mapOpen"
        >
          {{ mapOpen ? '접기' : '고치기' }}
        </button>
      </div>
      <KakaoMap
        v-if="mapOpen"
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

    <fieldset class="field">
      <legend class="field-label">본 때</legend>
      <div class="options">
        <label v-for="o in SEEN_OPTIONS" :key="o.minutes" class="option">
          <input v-model="minutesAgo" type="radio" name="seen-at" :value="o.minutes" />
          <span>{{ o.label }}</span>
        </label>
      </div>
    </fieldset>

    <fieldset class="field">
      <legend class="field-label">어떤 모습이었나요? 모두 골라 주세요</legend>
      <div class="options">
        <label v-for="o in LOOK_OPTIONS" :key="o" class="option">
          <input v-model="looks" type="checkbox" :value="o" @change="msg = ''" />
          <span>{{ o }}</span>
        </label>
      </div>
    </fieldset>

    <textarea
      id="report-memo"
      v-model="memo"
      :maxlength="MEMO_MAX"
      aria-label="더 적을 내용 (선택)"
      placeholder="더 적을 내용이 있으면 써 주세요 (선택)"
      @input="msg = ''"
    ></textarea>

    <div class="photo-row">
      <label class="upload-btn">
        <b>{{ photoName || '사진 올리기 (선택)' }}</b>
        <span class="sub">가까이 가서 찍지 마세요</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          class="file"
          @change="onPhotoChange"
        />
      </label>
      <button v-if="photoName" type="button" class="clear-photo-btn" @click="clearPhoto">제거</button>
    </div>
    <p v-if="photoError" class="inline-err" role="status">{{ photoError }}</p>

    <div v-if="photoUploadFailed" class="fallback-box" role="status">
      <p class="fallback-title">사진 첨부 없이 바로 보낼 수 있어요</p>
      <AppButton
        variant="on"
        :disabled="sending"
        @click="submitReport({ withoutPhoto: true })"
      >
        사진 없이 먼저 보내기
      </AppButton>
    </div>

    <div class="submit">
      <p v-if="msg" class="msg" :class="msgIsError ? 'err' : 'ok'" aria-live="polite">
        {{ msg }}
      </p>
      <AppButton
        variant="on"
        :disabled="sending"
        :loading="sending"
        loading-text="제보 보내는 중"
        @click="submitReport({ withoutPhoto: false })"
      >
        제보 보내기
      </AppButton>
    </div>
  </div>

  <!-- 제보를 보내면 바로 열린다 (004 FR-014) -->
  <Safety112Sheet
    :open="safetySheetOpen"
    :is-test="isTest"
    :source-label="sourceLabel"
    :alert="alert"
    :seen-at="sent?.seenAt ?? seenAt"
    @close="safetySheetOpen = false"
  />
</template>

<style scoped>
.sent {
  display: flex;
  flex-direction: column;
  min-height: calc(100dvh - 42px);
}
.sent .actions {
  margin-top: auto;
}
.close {
  align-self: flex-end;
  min-width: var(--tap);
  justify-content: flex-end;
  font-weight: 600;
}
.still {
  margin: 14px 0 24px;
  padding: 16px;
  border-radius: var(--radius);
  background: var(--gobg);
  font-weight: 700;
  text-align: center;
}
.report-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: calc(100dvh - 100px);
}
.safety-banner {
  margin: 0;
  padding: 12px 14px;
  border-radius: var(--radius);
  background: var(--gobg);
  color: var(--go-ink);
  font-size: 15px;
  font-weight: 700;
  line-height: 1.45;
}
.target {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--line);
  overflow-wrap: anywhere;
}
.photo {
  width: 40px;
  height: 40px;
}
.target .sub,
.place .sub,
.target b,
.place b {
  display: block;
}
.field {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  border: 0;
}
.field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  overflow-wrap: anywhere;
}
.field-label {
  margin-bottom: 8px;
  padding: 0;
  font-size: 15px;
  font-weight: 700;
}
.warn {
  color: var(--go-ink);
}
.text-btn {
  flex: none;
  min-width: var(--tap);
  min-height: var(--tap);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--brand);
  font-weight: 700;
  cursor: pointer;
}
.options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.option {
  position: relative;
  cursor: pointer;
}
.option input,
.file {
  position: absolute;
  opacity: 0;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  cursor: pointer;
}
.option span {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap);
  padding: 0 16px;
  border: 1px solid var(--line);
  border-radius: 99px;
  font-size: 15px;
}
.option input:checked + span {
  border-color: var(--on);
  background: var(--on);
  color: var(--on-fg);
  font-weight: 700;
}
.option input:focus-visible + span,
.upload-btn:focus-within {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.map-fallback {
  margin: 0;
  font-size: 12px;
  color: var(--mute);
  text-align: center;
}
textarea {
  width: 100%;
  min-height: 72px;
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
  position: relative;
  flex: 1;
  display: grid;
  min-height: var(--tap);
  padding: 10px 14px;
  border-radius: var(--radius);
  background: var(--bg);
  font-size: 15px;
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
.submit {
  position: sticky;
  bottom: 0;
  z-index: 1;
  margin: auto -18px -24px;
  padding: 0 18px calc(12px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--line);
  background: var(--card);
}
.submit .msg {
  padding-top: 10px;
}
</style>
