<script setup>
// 모의 경보 발령 (S-09, 001 US4). 실제 경보가 언제 올지 몰라 시연·개발용으로 만든다. 시민에게 알림을 보내지 않는다.
// 착의는 서버가 원문에서 뽑아 원문과 대조한 값이라 이 화면에서 고칠 수 없다 (FR-011).
import { ref, reactive, computed, onBeforeUnmount } from 'vue'
import { createMockAlert, recreateSeed } from '@/api/admin'
import { getAlert } from '@/api/alerts'
import { addressOf } from '@/utils/kakaoMap'
import { GENDER } from '@/utils/format'
import KakaoMap from '@/components/common/KakaoMap.vue'
import TestBadge from '@/components/alert/TestBadge.vue'

const START = { lat: 37.5006, lng: 127.0364 } // 역삼동. 지도를 처음 보여 줄 위치일 뿐 발령 지점이 아니다
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const PHOTO_MAX = 5 * 1024 * 1024
const POLL_MS = 2000
const POLL_MAX = 15

const REASON = {
  REQUIRED: '꼭 넣어야 하는 항목이에요.',
  INVALID_FORMAT: '형식이 맞지 않아요.',
  OUT_OF_RANGE: '넣을 수 있는 범위를 벗어났어요.',
  TOO_LARGE: '5MB 이하 사진만 올릴 수 있어요.',
  UNSUPPORTED_TYPE: 'JPEG, PNG, WebP 사진만 올릴 수 있어요.',
}
const FIELD_MESSAGE = {
  position: { REQUIRED: '지도를 눌러 목격 지점을 찍어 주세요.' },
  lastSeenAddr: { REQUIRED: '장소 설명을 넣어 주세요.', OUT_OF_RANGE: '200자까지 쓸 수 있어요.' },
  rawMessage: { REQUIRED: '경보 원문을 넣어 주세요.', OUT_OF_RANGE: '1000자까지 쓸 수 있어요.' },
  missingAt: { REQUIRED: '실종 일시를 넣어 주세요.', OUT_OF_RANGE: '지금보다 이전 시각이어야 해요.' },
  nameMasked: { OUT_OF_RANGE: '20자까지 쓸 수 있어요.' },
  age: { OUT_OF_RANGE: '0부터 120까지 넣을 수 있어요.' },
}

const blank = () => ({
  position: null,
  lastSeenAddr: '',
  rawMessage: '',
  missingAt: '',
  nameMasked: '',
  gender: '',
  age: '',
})
const form = reactive(blank())
const photo = ref(null)
const photoInput = ref(null)
const errors = reactive({})
const notice = ref('')
const sending = ref(false)

const result = ref(null) // { alertId, state: PENDING | SUCCESS | FAILED | SLOW | GONE, appearance }
const seeding = ref(false)
const seedNotice = ref(null) // { text, alertId? }
let pollTimer = null
let pollRun = 0
let pickRun = 0

const markers = computed(() => (form.position ? [{ ...form.position, type: 'alert' }] : []))
const rows = computed(() => {
  const a = result.value?.appearance
  return [
    ['키', a?.heightCm && `${a.heightCm}cm`],
    ['체형', a?.bodyType?.text],
    ['상의', a?.top?.text],
    ['하의', a?.bottom?.text],
    ['신발', a?.shoes?.text],
    ['그 밖의 특징', a?.features],
  ]
})

function setError(field, reason) {
  errors[field] = FIELD_MESSAGE[field]?.[reason] ?? REASON[reason] ?? REASON.INVALID_FORMAT
}

function clearErrors() {
  Object.keys(errors).forEach((key) => delete errors[key])
  notice.value = ''
}

async function pick(position) {
  form.position = position
  delete errors.position
  const run = ++pickRun
  const address = await addressOf(position)
  if (address && run === pickRun) {
    form.lastSeenAddr = address
    delete errors.lastSeenAddr
  }
}

function choosePhoto(event) {
  delete errors.photo
  photo.value = event.target.files[0] ?? null
}

// 서버와 같은 규칙을 먼저 확인해 빠진 항목을 한 번에 알려 준다. 최종 판단은 서버가 한다
function check() {
  clearErrors()
  if (!form.position) setError('position', 'REQUIRED')
  if (!form.lastSeenAddr.trim()) setError('lastSeenAddr', 'REQUIRED')
  if (!form.rawMessage.trim()) setError('rawMessage', 'REQUIRED')
  if (!form.missingAt) setError('missingAt', 'REQUIRED')
  else if (new Date(form.missingAt) > new Date()) setError('missingAt', 'OUT_OF_RANGE')
  if (form.age !== '' && !(Number.isInteger(form.age) && form.age >= 0 && form.age <= 120))
    setError('age', 'OUT_OF_RANGE')
  if (photo.value && !PHOTO_TYPES.includes(photo.value.type)) setError('photo', 'UNSUPPORTED_TYPE')
  else if (photo.value?.size > PHOTO_MAX) setError('photo', 'TOO_LARGE')
  return !Object.keys(errors).length
}

function showServerError(e) {
  if (e.code === 'PAYLOAD_TOO_LARGE') setError('photo', 'TOO_LARGE')
  for (const { field, reason } of e.fieldErrors ?? []) {
    const name = field.replace('missingPerson.', '')
    setError(['lastSeenLat', 'lastSeenLng'].includes(name) ? 'position' : name, reason)
  }
  notice.value = Object.keys(errors).length
    ? '발령하지 않았어요. 표시된 항목을 확인해 주세요.'
    : (e.message ?? '발령하지 못했어요. 잠시 후 다시 시도해 주세요.')
}

async function issue() {
  if (sending.value) return
  if (!check()) {
    notice.value = '발령하지 않았어요. 표시된 항목을 확인해 주세요.'
    return
  }
  sending.value = true
  try {
    const { alertId } = await createMockAlert(
      {
        lastSeenLat: form.position.lat,
        lastSeenLng: form.position.lng,
        lastSeenAddr: form.lastSeenAddr.trim(),
        rawMessage: form.rawMessage.trim(),
        missingAt: new Date(form.missingAt).toISOString(),
        missingPerson: {
          nameMasked: form.nameMasked.trim() || null,
          gender: form.gender || null,
          age: form.age === '' ? null : form.age,
        },
      },
      photo.value,
    )
    reset()
    watchExtraction(alertId)
  } catch (e) {
    showServerError(e)
  } finally {
    sending.value = false
  }
}

function reset() {
  pickRun++
  Object.assign(form, blank())
  photo.value = null
  if (photoInput.value) photoInput.value.value = ''
  clearErrors()
}

// 추출이 끝날 때까지 상세를 2초 간격으로 최대 15번 부른다 (contracts/admin-alerts.md)
function watchExtraction(alertId) {
  stopPolling()
  const run = pollRun
  let count = 0
  result.value = { alertId, state: 'PENDING', appearance: null }

  const poll = async () => {
    count++
    let alert
    try {
      alert = await getAlert(alertId)
    } catch (e) {
      alert = e.status === 404 ? null : undefined // 일시적인 실패는 다음 차례에 다시 본다
    }
    if (run !== pollRun) return
    const state = alert === null ? 'GONE' : alert?.appearance?.extractStatus
    if (state && state !== 'PENDING') {
      result.value = { alertId, state, appearance: alert?.appearance ?? null }
    } else if (count >= POLL_MAX) {
      result.value = { alertId, state: 'SLOW', appearance: null }
    } else {
      pollTimer = setTimeout(poll, POLL_MS)
    }
  }
  pollTimer = setTimeout(poll, POLL_MS)
}

function stopPolling() {
  pollRun++
  clearTimeout(pollTimer)
}

async function makeSeed() {
  if (seeding.value) return
  seeding.value = true
  seedNotice.value = null
  try {
    const { alertId } = await recreateSeed()
    seedNotice.value = { text: `#${alertId} 시드 경보를 만들었어요.`, alertId }
  } catch (e) {
    seedNotice.value = {
      text:
        e.code === 'SEED_ALREADY_ACTIVE'
          ? '진행 중인 시드 경보가 이미 있어요. 해제한 뒤에 다시 만들 수 있어요.'
          : (e.message ?? '만들지 못했어요. 잠시 후 다시 시도해 주세요.'),
    }
  } finally {
    seeding.value = false
  }
}

onBeforeUnmount(stopPolling)
</script>

<template>
  <h1 class="ttl">모의 경보 발령 <TestBadge /></h1>
  <p class="sub">
    시연·개발용 경보를 만들어요. 시민 화면에는 TEST 표시가 붙고, 알림은 보내지 않아요.
  </p>

  <div class="cols">
    <form class="panel" novalidate @submit.prevent="issue">
      <section>
        <h2 id="where">마지막 목격 지점 <em>필수</em></h2>
        <KakaoMap
          :center="START"
          :level="4"
          :height="240"
          label="지도를 눌러 지점을 찍어 주세요"
          :markers="markers"
          @pick="pick"
        />
        <p v-if="errors.position" class="err-msg" role="alert">{{ errors.position }}</p>
        <label class="field">
          <span>장소 설명 <em>필수</em></span>
          <input
            v-model="form.lastSeenAddr"
            class="box"
            maxlength="200"
            placeholder="지도를 누르면 주소가 들어가요. 고칠 수 있어요"
            :aria-invalid="!!errors.lastSeenAddr"
            aria-describedby="err-addr"
          />
          <small v-if="errors.lastSeenAddr" id="err-addr" class="err-msg">{{
            errors.lastSeenAddr
          }}</small>
        </label>
      </section>

      <section>
        <h2>경보 내용</h2>
        <label class="field">
          <span>경보 원문 <em>필수</em></span>
          <textarea
            v-model="form.rawMessage"
            rows="4"
            class="box"
            maxlength="1000"
            placeholder="재난문자처럼 적어 주세요. 키·체형·옷차림은 이 글에 적힌 것만 뽑아요"
            :aria-invalid="!!errors.rawMessage"
            aria-describedby="err-raw"
          ></textarea>
          <small v-if="errors.rawMessage" id="err-raw" class="err-msg">{{
            errors.rawMessage
          }}</small>
        </label>
        <label class="field">
          <span>실종 일시 <em>필수</em></span>
          <input
            v-model="form.missingAt"
            type="datetime-local"
            class="box short"
            :aria-invalid="!!errors.missingAt"
            aria-describedby="err-missing"
          />
          <small v-if="errors.missingAt" id="err-missing" class="err-msg">{{
            errors.missingAt
          }}</small>
        </label>
      </section>

      <section>
        <h2>실종자 정보 <small>선택. 비워 두면 미상으로 보여요</small></h2>
        <div class="person">
          <label class="field">
            <span>가린 이름</span>
            <input
              v-model="form.nameMasked"
              class="box"
              maxlength="20"
              placeholder="김○○"
              :aria-invalid="!!errors.nameMasked"
              aria-describedby="err-name"
            />
            <small v-if="errors.nameMasked" id="err-name" class="err-msg">{{
              errors.nameMasked
            }}</small>
          </label>
          <label class="field">
            <span>성별</span>
            <select v-model="form.gender" class="box">
              <option value="">미상</option>
              <option v-for="(label, key) in GENDER" :key="key" :value="key">{{ label }}</option>
            </select>
          </label>
          <label class="field">
            <span>나이</span>
            <input
              v-model.number="form.age"
              type="number"
              inputmode="numeric"
              min="0"
              max="120"
              class="box"
              :aria-invalid="!!errors.age"
              aria-describedby="err-age"
            />
            <small v-if="errors.age" id="err-age" class="err-msg">{{ errors.age }}</small>
          </label>
        </div>
        <label class="field">
          <span>사진 (JPEG·PNG·WebP, 5MB 이하)</span>
          <input
            ref="photoInput"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            class="box"
            :aria-invalid="!!errors.photo"
            aria-describedby="err-photo"
            @change="choosePhoto"
          />
          <small v-if="errors.photo" id="err-photo" class="err-msg">{{ errors.photo }}</small>
        </label>
      </section>

      <p v-if="notice" class="err-msg notice" role="alert">{{ notice }}</p>
      <div class="actions">
        <button type="submit" class="primary" :disabled="sending">
          {{ sending ? '발령하는 중…' : '모의 경보 발령' }}
        </button>
        <button type="button" class="plain" :disabled="sending" @click="reset">비우기</button>
      </div>
    </form>

    <aside class="side">
      <div v-if="result" class="panel" aria-live="polite">
        <h2>발령 결과 <TestBadge /></h2>
        <p class="done">#{{ result.alertId }} 경보를 발령했어요.</p>

        <p v-if="result.state === 'PENDING'" class="sub">원문에서 착의를 뽑는 중이에요…</p>
        <p v-else-if="result.state === 'FAILED'" class="sub">
          착의 추출 실패. 경보는 그대로 있고, 상세에는 원문과 사진이 보여요.
        </p>
        <p v-else-if="result.state === 'SLOW'" class="sub">
          착의 추출이 늦어지고 있어요. 상세 화면에서 확인해 주세요.
        </p>
        <p v-else-if="result.state === 'GONE'" class="sub">이 경보는 그사이 종료됐어요.</p>
        <dl v-else class="items">
          <template v-for="[name, value] in rows" :key="name">
            <dt>{{ name }}</dt>
            <dd :class="{ unknown: !value }">{{ value || '미상' }}</dd>
          </template>
        </dl>

        <RouterLink
          v-if="result.state !== 'GONE'"
          class="link"
          :to="{ name: 'alert-detail', params: { id: result.alertId } }"
        >
          상세 화면 보기
        </RouterLink>
      </div>

      <div class="panel">
        <h2>시드 경보</h2>
        <p class="sub">시연용 기본 경보예요. 해제한 뒤 같은 내용을 새 번호로 다시 만들 수 있어요.</p>
        <button type="button" class="plain wide" :disabled="seeding" @click="makeSeed">
          {{ seeding ? '만드는 중…' : '시드 경보 다시 만들기' }}
        </button>
        <div v-if="seedNotice" role="status">
          <p class="seed-notice">{{ seedNotice.text }}</p>
          <RouterLink
            v-if="seedNotice.alertId"
            class="link"
            :to="{ name: 'alert-detail', params: { id: seedNotice.alertId } }"
          >
            상세 화면 보기
          </RouterLink>
        </div>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.ttl {
  display: flex;
  align-items: center;
  gap: 10px;
}
.cols {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
  margin-top: 16px;
}
@media (max-width: 900px) {
  .cols {
    grid-template-columns: minmax(0, 1fr);
  }
}
.panel {
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 18px;
  background: var(--card);
}
.side {
  display: grid;
  gap: 12px;
}
h2 {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0 0 10px;
  font-size: 15px;
}
h2 small {
  color: var(--mute);
  font-weight: 400;
}
em {
  color: var(--danger);
  font-size: 12px;
  font-style: normal;
  font-weight: 700;
}
section + section {
  margin-top: 22px;
}
.field {
  display: grid;
  gap: 6px;
  margin-top: 12px;
}
.field > span {
  color: var(--mute);
  font-size: 13px;
}
.box {
  width: 100%;
  max-width: 100%;
  min-height: var(--tap);
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--ink);
}
input[type='file'].box {
  max-width: 100%;
  overflow: hidden;
}
select.box {
  font: inherit;
}
.box:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: -1px;
}
.box[aria-invalid='true'] {
  border-color: var(--danger);
}
textarea.box {
  resize: vertical;
}
.short {
  width: 100%;
  max-width: 260px;
}
.person {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 0 12px;
}
.notice {
  margin-top: 16px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 18px;
}
.primary,
.plain {
  min-height: 48px;
  padding: 0 22px;
  border-radius: 12px;
  font-weight: 700;
  cursor: pointer;
}
.primary {
  border: 0;
  background: var(--on);
  color: var(--on-fg);
}
.plain {
  border: 1px solid var(--line);
  background: var(--card);
}
.primary:disabled,
.plain:disabled {
  opacity: 0.5;
  cursor: default;
}
.primary:focus-visible,
.plain:focus-visible,
.link:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.wide {
  width: 100%;
  margin-top: 12px;
}
.done {
  margin: 0 0 8px;
  font-weight: 700;
}
.items {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  gap: 8px 12px;
  margin: 0;
  font-size: 14px;
}
.items dt {
  color: var(--mute);
}
.items dd {
  margin: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.items .unknown {
  color: var(--mute);
  font-weight: 400;
}
.seed-notice {
  margin: 12px 0 0;
  font-size: 14px;
}
.link {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap);
  margin-top: 6px;
  color: var(--on-ink);
  font-size: 14px;
  font-weight: 700;
}
</style>
