<script setup>
// 모의 경보 발령 (S-09, 001 US4). 실제 경보가 언제 올지 몰라 시연·개발용으로 만든다. 알림은 시연 휴대폰에만 보낸다(007).
// 착의는 서버가 원문에서 뽑아 원문과 대조한 값이라 이 화면에서 고칠 수 없다 (FR-011).
import { ref, reactive, computed, onBeforeUnmount } from 'vue'
import { createMockAlert, recreateSeed } from '@/api/admin'
import { getAlert } from '@/api/alerts'
import { useRealtime } from '@/composables/useRealtime'
import { addressOf } from '@/utils/kakaoMap'
import { GENDER, missingAtText, outfitTexts } from '@/utils/format'
import { excerptOf, markWords } from '@/utils/markWords'
import LoadingLabel from '@/components/common/LoadingLabel.vue'
import KakaoMap from '@/components/common/KakaoMap.vue'
import Figure3D from '@/components/alert/Figure3D.vue'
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
  missingAt: {
    REQUIRED: '실종 일시를 넣어 주세요.',
    OUT_OF_RANGE: '지금보다 이전 시각이어야 해요.',
  },
  nameMasked: { OUT_OF_RANGE: '20자까지 쓸 수 있어요.' },
  age: { OUT_OF_RANGE: '0부터 120까지 넣을 수 있어요.' },
}

// 시연 예시. 옷 색이 서로 뚜렷하게 다르고 키·체형이 다 적혀 3D 모형에서 잘 드러난다
const EXAMPLE = {
  position: START,
  lastSeenAddr: '역삼공원 정문',
  rawMessage:
    '[실종경보] 역삼공원 정문 인근에서 배회 중 실종된 김○○ 씨(남, 78세)를 찾습니다. 175cm, 통통한 체형, 빨간 후드티, 청바지, 검정 운동화, 흰머리. 보신 분은 112로 신고 바랍니다.',
  nameMasked: '김○○',
  gender: 'M',
  age: 78,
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
const whenOpen = ref(false)
const personOpen = ref(false)
const errors = reactive({})
const notice = ref('')
const sending = ref(false)

const result = ref(null) // { alertId, state: PENDING | SUCCESS | FAILED | SLOW | GONE, alert }
const seeding = ref(false)
const seedNotice = ref(null) // { text, alertId? }
let pollTimer = null
let pollRun = 0
let pickRun = 0

const markers = computed(() =>
  form.position ? [{ ...form.position, type: 'alert', caption: '마지막 목격' }] : [],
)
const whenText = computed(() =>
  form.missingAt ? missingAtText({ missingAt: new Date(form.missingAt) }) : '',
)
const personText = computed(() =>
  [
    form.nameMasked.trim(),
    GENDER[form.gender],
    form.age !== '' && form.age != null && `${form.age}세`,
    photo.value && '사진 1장',
  ]
    .filter(Boolean)
    .join(' · '),
)
// 문자에 적힌 옷이 3D 옷차림으로 바뀌는 것을 보여 준다. 문자에 없는 옷은 회색으로 남는다
const issued = computed(() => result.value?.alert ?? null)
const outfit = computed(() => outfitTexts(issued.value))
const excerpt = computed(() =>
  markWords(excerptOf(issued.value?.rawMessage, outfit.value), outfit.value),
)
const missingText = computed(() => {
  const a = issued.value?.appearance
  const missing = [
    ['상의는', a?.top?.text],
    ['하의는', a?.bottom?.text],
    ['신발은', a?.shoes?.text],
  ].filter(([, text]) => !text)
  if (!missing.length) return '문자에 적힌 옷을 모두 입혔어요'
  const names = missing.map(([name], i) => (i < missing.length - 1 ? name.slice(0, 2) : name))
  return `${names.join(', ')} 문자에 없어서 회색으로 남겨요`
})
const rows = computed(() => {
  const a = issued.value?.appearance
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
  if (field === 'missingAt') whenOpen.value = true
  if (['nameMasked', 'gender', 'age', 'photo'].includes(field)) personOpen.value = true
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
    ? '보내지 않았어요. 표시된 항목을 확인해 주세요.'
    : (e.message ?? '보내지 못했어요. 잠시 후 다시 시도해 주세요.')
}

async function issue() {
  if (sending.value) return
  if (!check()) {
    notice.value = '보내지 않았어요. 표시된 항목을 확인해 주세요.'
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

// 한 시간 전에 실종된 것으로 채운다. datetime-local은 기기 시각을 그대로 받는다
function fillExample() {
  reset()
  const at = new Date(Date.now() - 60 * 60000)
  at.setMinutes(at.getMinutes() - at.getTimezoneOffset())
  Object.assign(form, {
    ...EXAMPLE,
    position: { ...START },
    missingAt: at.toISOString().slice(0, 16),
  })
}

function reset() {
  pickRun++
  Object.assign(form, blank())
  photo.value = null
  if (photoInput.value) photoInput.value.value = ''
  whenOpen.value = false
  personOpen.value = false
  clearErrors()
}

// 추출이 끝날 때까지 상세를 2초 간격으로 최대 15번 부른다 (contracts/admin-alerts.md)
function watchExtraction(alertId) {
  stopPolling()
  const run = pollRun
  let count = 0
  result.value = { alertId, state: 'PENDING', alert: null }
  realtime.start()

  const poll = async () => {
    count++
    let alert
    try {
      alert = await getAlert(alertId)
    } catch (e) {
      alert = e.status === 404 ? null : undefined // 일시적인 실패는 다음 차례에 다시 본다
    }
    if (run !== pollRun) return
    if (alert === null) {
      endIssued(alertId)
      return
    }
    const state = alert?.appearance?.extractStatus
    if (state && state !== 'PENDING') {
      result.value = { alertId, state, alert }
    } else if (count >= POLL_MAX) {
      result.value = { alertId, state: 'SLOW', alert: null }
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

// 보낸 경보를 보여 주는 동안 다른 곳에서 해제하면 원문, 사진, 옷차림을 바로 지운다 (FR-020)
const realtime = useRealtime({
  mode: 'public',
  alertId: () => result.value?.alertId ?? null,
  onEvent(msg) {
    if (msg?.type === 'ALERT_RELEASED') endIssued(msg.alertId)
  },
  async onResync() {
    const id = result.value?.alertId
    if (id == null) return
    try {
      const latest = await getAlert(id, { suppressToast: true })
      if (latest?.status !== 'ACTIVE') endIssued(id)
    } catch {
      // 일시적인 실패는 다음 차례에 다시 본다
    }
  },
})

function endIssued(alertId) {
  if (Number(alertId) !== Number(result.value?.alertId)) return
  stopPolling()
  realtime.stop()
  result.value = { alertId: result.value.alertId, state: 'GONE', alert: null }
}

async function makeSeed() {
  if (seeding.value) return
  seeding.value = true
  seedNotice.value = null
  try {
    const { alertId } = await recreateSeed()
    seedNotice.value = { text: `경보 #${alertId}을 만들었어요.`, alertId }
  } catch (e) {
    seedNotice.value = {
      text:
        e.code === 'SEED_ALREADY_ACTIVE'
          ? '기본 경보가 이미 있어요. 해제한 뒤에 다시 만들 수 있어요.'
          : (e.message ?? '만들지 못했어요. 잠시 후 다시 시도해 주세요.'),
    }
  } finally {
    seeding.value = false
  }
}

onBeforeUnmount(stopPolling)
</script>

<template>
  <div class="cols">
    <form novalidate @submit.prevent="issue">
      <div class="head">
        <h1 class="ttl">모의 경보 보내기 <TestBadge /></h1>
        <button type="button" class="example" :disabled="sending" @click="fillExample">
          시연 예시 채우기
        </button>
      </div>

      <section>
        <label class="field">
          <span class="label">경보 문자 원문 <em>필수</em></span>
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
      </section>

      <section>
        <div class="map-head">
          <h2>마지막 목격 위치 <em>필수</em></h2>
          <span class="sub">지도를 눌러 고를 수 있어요</span>
        </div>
        <KakaoMap :center="START" :level="4" :height="220" :markers="markers" @pick="pick" />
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

      <section class="fold">
        <div class="fold-head">
          <span class="sub">본 때 <em>필수</em></span>
          <b :class="{ unknown: !whenText }">{{ whenText || '아직 넣지 않았어요' }}</b>
          <button type="button" :aria-expanded="whenOpen" @click="whenOpen = !whenOpen">
            {{ whenOpen ? '접기' : '고치기' }}
          </button>
        </div>
        <template v-if="whenOpen">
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
        </template>
      </section>

      <section class="fold">
        <div class="fold-head">
          <span class="sub">실종자 정보</span>
          <b :class="{ unknown: !personText }">{{ personText || '비워 두면 미상으로 보여요' }}</b>
          <button type="button" :aria-expanded="personOpen" @click="personOpen = !personOpen">
            {{ personOpen ? '접기' : '고치기' }}
          </button>
        </div>
        <!-- 고른 사진 파일이 남아 있도록 없애지 않고 숨긴다 -->
        <div v-show="personOpen">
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
        </div>
      </section>

      <p v-if="notice" class="err-msg notice" role="alert">{{ notice }}</p>
      <button type="submit" class="primary" :disabled="sending" :aria-busy="sending">
        <LoadingLabel :loading="sending" text="보내는 중">모의 경보 보내기</LoadingLabel>
      </button>
      <p class="sub foot">
        시민 화면에는 TEST 표시가 붙어요. 알림은 시연 휴대폰에만 보내요.
        <button type="button" class="clear" :disabled="sending" @click="reset">비우기</button>
      </p>
    </form>

    <aside class="side">
      <div class="panel preview" aria-live="polite">
        <h2>시민에게는 이렇게 보여요</h2>
        <p v-if="!result" class="sub">경보를 보내면 문자에 적힌 옷이 3D 옷차림으로 바뀌어요.</p>
        <p v-else-if="result.state === 'PENDING'" class="sub">
          경보 #{{ result.alertId }}을 보냈어요. 문자에서 옷차림을 찾고 있어요…
        </p>
        <p v-else-if="result.state === 'FAILED'" class="sub">
          옷차림을 읽지 못했어요. 경보는 그대로 있고, 시민에게는 원문과 사진이 보여요.
        </p>
        <p v-else-if="result.state === 'SLOW'" class="sub">
          옷차림을 찾는 데 시간이 걸려요. 상세 화면에서 확인해 주세요.
        </p>
        <p v-else-if="result.state === 'GONE'" class="sub">이 경보는 그사이 해제됐어요.</p>
        <template v-else>
          <p class="sub">문자에 적힌 옷이 3D 옷차림으로 바뀌어요</p>
          <template v-if="excerpt.length">
            <p class="excerpt">
              <component :is="part.mark ? 'mark' : 'span'" v-for="(part, k) in excerpt" :key="k">{{
                part.text
              }}</component>
            </p>
            <p class="arrow" aria-hidden="true">↓</p>
          </template>
          <Figure3D
            class="outfit"
            :appearance="issued.appearance"
            :age="issued.missingPerson?.age ?? null"
            :photo-url="issued.missingPerson?.photoUrl ?? null"
          />
          <div v-if="outfit.length" class="honest">
            <b>{{ missingText }}</b>
            <span>없는 정보는 지어내지 않아요</span>
          </div>
          <details>
            <summary>문자에서 찾은 항목 모두 보기</summary>
            <dl class="items">
              <template v-for="[name, value] in rows" :key="name">
                <dt>{{ name }}</dt>
                <dd :class="{ unknown: !value }">{{ value || '문자에 없어요' }}</dd>
              </template>
            </dl>
          </details>
        </template>

        <div v-if="result && result.state !== 'GONE'" class="links">
          <RouterLink :to="{ name: 'alert-detail', params: { id: result.alertId } }">
            시민 상세 화면
          </RouterLink>
          <RouterLink :to="{ name: 'admin', query: { alert: result.alertId } }">
            관제 현황에서 보기
          </RouterLink>
        </div>
      </div>

      <div class="seed">
        <span>
          <b>시연용 기본 경보</b>
          <span class="sub">해제한 뒤 같은 내용으로 다시 만들어요</span>
        </span>
        <button
          type="button"
          class="plain"
          :disabled="seeding"
          :aria-busy="seeding"
          @click="makeSeed"
        >
          <LoadingLabel :loading="seeding" text="만드는 중">다시 만들기</LoadingLabel>
        </button>
        <p v-if="seedNotice" class="seed-notice" role="status">
          {{ seedNotice.text }}
          <RouterLink
            v-if="seedNotice.alertId"
            :to="{ name: 'admin', query: { alert: seedNotice.alertId } }"
          >
            관제 현황에서 보기
          </RouterLink>
        </p>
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
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 32px 80px;
  align-items: start;
  max-width: 1360px;
  margin: 0 auto;
  padding: 20px var(--admin-gutter) 32px;
}
.panel {
  border: 1px solid var(--line);
  border-radius: 20px;
  padding: 28px 32px;
  background: var(--card);
}
.preview h2 {
  margin-bottom: 2px;
  font-size: 21px;
}
@media (max-width: 900px) {
  .cols {
    grid-template-columns: minmax(0, 1fr);
  }
  .panel {
    padding: 18px;
  }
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
section {
  margin-top: 16px;
}
.head,
.map-head,
.fold-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.head {
  flex-wrap: wrap;
}
.example {
  min-height: var(--tap);
  padding: 0 18px;
  border: 1.5px solid var(--brand);
  border-radius: 12px;
  background: var(--card);
  color: var(--brand);
  font-weight: 700;
  cursor: pointer;
}
.field > .label {
  color: var(--ink);
  font-size: 15px;
  font-weight: 700;
}
.fold {
  margin-top: 12px;
  padding: 6px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
}
.fold-head {
  min-height: var(--tap);
}
.fold-head .sub {
  flex: none;
  width: 96px;
}
.fold-head b {
  flex: 1;
  overflow-wrap: anywhere;
}
.fold-head .unknown {
  color: var(--mute);
  font-weight: 400;
}
.fold-head button,
.clear {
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
.foot {
  margin-top: 8px;
  text-align: center;
}
.clear {
  margin-left: 8px;
  color: var(--mute);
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
.primary,
.plain {
  min-height: 48px;
  padding: 0 22px;
  border-radius: 12px;
  font-weight: 700;
  cursor: pointer;
}
.primary {
  width: 100%;
  margin-top: 18px;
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
.example:focus-visible,
.fold-head button:focus-visible,
.clear:focus-visible,
.plain:focus-visible,
.links a:focus-visible,
.seed-notice a:focus-visible,
summary:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.excerpt {
  margin: 14px 0 0;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--bg);
  font-size: 17px;
  text-align: center;
  word-break: keep-all;
}
.excerpt mark {
  background: none;
  color: inherit;
  font-weight: 700;
  text-decoration: underline;
  text-decoration-thickness: 2px;
  text-underline-offset: 4px;
}
.arrow {
  margin: 2px 0 6px;
  color: var(--brand);
  font-size: 26px;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
}
.outfit {
  max-width: 380px;
  margin: 8px auto 0;
}
.honest {
  display: grid;
  gap: 2px;
  margin-top: 14px;
  padding: 14px;
  border-radius: 12px;
  background: var(--bg);
  text-align: center;
}
.honest b {
  font-size: 16px;
}
.honest span {
  color: var(--mute);
  font-size: 14px;
}
details {
  margin-top: 8px;
}
summary {
  display: flex;
  align-items: center;
  min-height: var(--tap);
  color: var(--mute);
  font-size: 14px;
  cursor: pointer;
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
.links {
  display: flex;
  flex-wrap: wrap;
  gap: 0 20px;
  margin-top: 8px;
}
.links a,
.seed-notice a {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap);
  color: var(--on-ink);
  font-size: 14px;
  font-weight: 700;
}
.seed {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 0 4px;
}
.seed > span {
  display: grid;
}
.seed-notice {
  flex-basis: 100%;
  margin: 0;
  font-size: 14px;
}
</style>
