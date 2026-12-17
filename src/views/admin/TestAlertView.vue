<script setup>
// 테스트 실종경보 보내기 (ALT-03). 실제 경보가 언제 올지 몰라 시연·개발용으로 직접 만든다.
import { ref, reactive, computed, onMounted } from 'vue'
import { createTestAlert, releaseAlert } from '@/api/admin'
import { getAlerts } from '@/api/alerts'
import { addressOf } from '@/utils/kakaoMap'
import { timeAgo } from '@/utils/format'
import KakaoMap from '@/components/common/KakaoMap.vue'

const START = { lat: 37.5006, lng: 127.0364 } // 역삼동
const GENDERS = { M: '남', F: '여' }
const TARGETS = { CHILD: '아동', DEMENTIA: '치매', DISABLED: '지적장애' }

const blank = () => ({
  lastSeenLat: START.lat,
  lastSeenLng: START.lng,
  lastSeenAddr: '역삼동 ○○공원 인근',
  nameMasked: '김○○',
  gender: 'M',
  age: 78,
  targetType: 'DEMENTIA',
  rawMessage: '',
  sendPush: true,
})
const form = reactive(blank())
const sending = ref(false)
const error = ref('')
const result = ref(null)
const recent = ref([])

const pos = computed(() => ({ lat: form.lastSeenLat, lng: form.lastSeenLng }))
const valid = computed(
  () =>
    form.lastSeenAddr.trim() && form.nameMasked.trim() && form.age > 0 && form.rawMessage.trim(),
)
const preview = computed(
  () =>
    `${form.lastSeenAddr || '실종 장소'} · ${form.age || '?'}세 ${form.gender === 'M' ? '남성' : '여성'}`,
)

async function pick(p) {
  form.lastSeenLat = p.lat
  form.lastSeenLng = p.lng
  form.lastSeenAddr = (await addressOf(p)) ?? form.lastSeenAddr
}

function fillExample() {
  const who = form.gender === 'M' ? '씨(남' : '씨(여'
  form.rawMessage = `[실종경보] ${form.lastSeenAddr}에서 배회 중 실종된 ${form.nameMasked} ${who}, ${form.age}세)를 찾습니다. 170cm, 마른 체형, 회색 점퍼, 검정 바지, 흰 운동화, 안경 착용.`
}

function reset() {
  Object.assign(form, blank())
  error.value = ''
}

async function send() {
  if (!valid.value || sending.value) return
  sending.value = true
  error.value = ''
  try {
    const res = await createTestAlert({
      lastSeenLat: form.lastSeenLat,
      lastSeenLng: form.lastSeenLng,
      lastSeenAddr: form.lastSeenAddr,
      rawMessage: form.rawMessage,
      missingPerson: {
        nameMasked: form.nameMasked,
        gender: form.gender,
        age: Number(form.age),
        targetType: form.targetType,
      },
      sendPush: form.sendPush,
    })
    result.value = res
    recent.value.unshift({
      alertId: res.alertId,
      name: form.nameMasked,
      addr: form.lastSeenAddr,
      issuedAt: new Date().toISOString(),
      status: res.status,
    })
  } catch {
    error.value = '보내지 못했어요. 잠시 후 다시 시도해 주세요.'
  } finally {
    sending.value = false
  }
}

async function release(item) {
  const res = await releaseAlert(item.alertId)
  item.status = res.status
}

onMounted(async () => {
  const alerts = await getAlerts({ ...START, radius: 5 })
  recent.value = alerts
    .filter((a) => a.source === 'TEST')
    .map((a) => ({
      alertId: a.alertId,
      name: a.missingPerson?.nameMasked ?? '(삭제됨)',
      addr: a.lastSeenAddr,
      issuedAt: a.issuedAt,
      status: a.status,
    }))
})
</script>

<template>
  <h1 class="ttl">테스트 실종경보 보내기 <span class="tag on">TEST</span></h1>
  <p class="sub">
    실제 경보는 언제 올지 몰라서, 시연·개발용 경보를 직접 만들어 보냅니다. 실제 경보와 같은
    흐름(인상착의 추출 → 수색 구역 생성 → 반경 내 푸시)을 그대로 탑니다.
  </p>

  <div class="cols">
    <form class="panel" @submit.prevent="send">
      <section>
        <h2><i>1</i>실종 위치</h2>
        <KakaoMap
          :center="pos"
          :level="4"
          :height="180"
          label="지도를 눌러 실종 위치를 찍어주세요"
          :markers="[{ ...pos, type: 'alert' }]"
          @pick="pick"
        />
        <label class="input">
          <input v-model="form.lastSeenAddr" aria-label="실종 장소" />
          <small>지도에서 자동 입력</small>
        </label>
      </section>

      <section>
        <h2><i>2</i>실종자 정보</h2>
        <div class="person">
          <label class="field">
            <span>이름 (가린 형태)</span>
            <input v-model="form.nameMasked" class="box" style="width: 140px" />
          </label>
          <div class="field">
            <span>성별</span>
            <div class="chips" role="radiogroup" aria-label="성별">
              <button
                v-for="(label, key) in GENDERS"
                :key="key"
                type="button"
                role="radio"
                :aria-checked="form.gender === key"
                :class="{ a: form.gender === key }"
                @click="form.gender = key"
              >
                {{ label }}
              </button>
            </div>
          </div>
          <label class="field">
            <span>나이</span>
            <input
              v-model.number="form.age"
              type="number"
              min="1"
              class="box"
              style="width: 76px"
            />
          </label>
          <div class="field">
            <span>대상</span>
            <div class="chips" role="radiogroup" aria-label="대상">
              <button
                v-for="(label, key) in TARGETS"
                :key="key"
                type="button"
                role="radio"
                :aria-checked="form.targetType === key"
                :class="{ a: form.targetType === key }"
                @click="form.targetType = key"
              >
                {{ label }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section>
        <h2><i>3</i>경보 원문</h2>
        <textarea
          v-model="form.rawMessage"
          rows="3"
          class="box"
          aria-label="경보 원문"
          placeholder="재난문자처럼 적어주세요. 키·체형·옷차림이 들어가야 3D로 보여요."
        ></textarea>
        <div class="hint">
          <button type="button" class="small" @click="fillExample">예시 문장 넣기</button>
          <span class="sub">이 문장에서 LLM이 키·체형·옷차림을 뽑아 3D로 보여줘요</span>
        </div>
      </section>

      <section>
        <h2><i>4</i>알림</h2>
        <div class="push">
          <button
            type="button"
            role="switch"
            class="switch"
            :aria-checked="form.sendPush"
            aria-label="반경 안 사용자에게 푸시 보내기"
            @click="form.sendPush = !form.sendPush"
          ></button>
          <div>
            <b>반경 안 사용자에게 푸시 보내기</b>
            <p class="sub">끄면 경보만 만들고 알림은 보내지 않아요 (반복 테스트용)</p>
          </div>
        </div>
      </section>

      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="actions">
        <button type="submit" class="primary" :disabled="!valid || sending">
          {{ sending ? '보내는 중…' : '테스트 경보 보내기' }}
        </button>
        <button type="button" class="ghost" @click="reset">초기화</button>
      </div>
    </form>

    <aside class="side">
      <div class="panel">
        <h2>알림 미리보기 <small class="sub">받는 사람 폰에 이렇게 떠요</small></h2>
        <div class="lock">
          <div class="notif">
            <p class="app"><span class="icon">ON</span>ON동네 · 지금</p>
            <b>[테스트] 실종경보</b>
            <p>{{ preview }}</p>
          </div>
        </div>
        <p class="sub">
          제목 앞에 [테스트]를 붙여 실제 경보와 구분해요. 누르면 실종자 상세로 가요.
        </p>
      </div>

      <div v-if="result" class="panel" aria-live="polite">
        <h2>
          보낸 결과 <span class="tag ok">경보 #{{ result.alertId }} 생성됨</span>
        </h2>
        <dl class="steps">
          <dt>인상착의 추출</dt>
          <dd>{{ result.extractStatus === 'SUCCESS' ? '성공' : '실패 · 기본 모델로 보여요' }}</dd>
          <dt>수색 구역</dt>
          <dd>{{ result.zoneCount }}개 생성</dd>
          <dt>푸시 발송</dt>
          <dd>{{ result.pushedCount }}명</dd>
        </dl>
        <div class="hint">
          <RouterLink class="small" :to="{ name: 'alert-detail', params: { id: result.alertId } }">
            상세 화면 보기 →
          </RouterLink>
          <RouterLink
            class="small ghost"
            :to="{ name: 'zone-map', params: { id: result.alertId } }"
          >
            수색 지도 보기 →
          </RouterLink>
        </div>
      </div>

      <div class="panel">
        <h2>
          최근 테스트 경보
          <small class="sub">해제하면 수색이 끝나고 사진·인상착의가 삭제돼요</small>
        </h2>
        <p v-if="!recent.length" class="sub">아직 보낸 테스트 경보가 없어요</p>
        <div v-for="item in recent" :key="item.alertId" class="item">
          <div>
            <b>#{{ item.alertId }} {{ item.name }} · {{ item.addr }}</b>
            <p class="sub">{{ timeAgo(item.issuedAt) }}</p>
          </div>
          <span :class="['tag', item.status === 'ACTIVE' ? 'on' : 'off']">
            {{ item.status === 'ACTIVE' ? '진행 중' : '해제됨' }}
          </span>
          <button
            v-if="item.status === 'ACTIVE'"
            type="button"
            class="small danger"
            @click="release(item)"
          >
            해제
          </button>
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
.tag {
  display: inline-flex;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}
.tag.on {
  background: var(--onbg);
  color: var(--on);
}
.tag.ok {
  background: var(--okbg);
  color: var(--ok);
}
.tag.off {
  background: var(--bg);
  color: var(--mute);
}
.cols {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
  margin-top: 16px;
}
@media (max-width: 900px) {
  .cols {
    grid-template-columns: 1fr;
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
  font-size: 15px;
  margin: 0 0 10px;
}
h2 i {
  font-style: normal;
  font-size: 12px;
  padding: 0 8px;
  border-radius: 10px;
  background: var(--onbg);
  color: var(--on);
}
h2 small {
  font-weight: 400;
}
section + section {
  margin-top: 18px;
}
.box,
.input {
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
}
.box {
  min-height: var(--tap);
  padding: 10px 12px;
  width: 100%;
}
textarea.box {
  resize: vertical;
}
.input {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  padding: 0 12px;
}
.input input {
  flex: 1;
  min-height: var(--tap);
  border: 0;
  background: none;
  outline: none;
}
.input:focus-within,
.box:focus {
  outline: 2px solid var(--ink);
  outline-offset: -1px;
}
.input small {
  color: var(--mute);
  white-space: nowrap;
}
.person {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.field {
  display: grid;
  gap: 6px;
}
.field > span {
  font-size: 12px;
  color: var(--mute);
}
.chips {
  display: flex;
  gap: 6px;
}
.chips button {
  min-height: var(--tap);
  padding: 0 16px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  cursor: pointer;
}
.chips button.a {
  background: var(--ink);
  border-color: var(--ink);
  color: var(--card);
  font-weight: 700;
}
.hint {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 8px;
}
.small {
  min-height: 34px;
  display: inline-flex;
  align-items: center;
  padding: 0 12px;
  border: 1px solid var(--ink);
  border-radius: 8px;
  background: var(--card);
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
  text-decoration: none;
  cursor: pointer;
}
.small.ghost {
  border-color: var(--line);
}
.small.danger {
  border-color: var(--danger);
  color: var(--danger);
}
.push {
  display: flex;
  align-items: center;
  gap: 12px;
}
.push b {
  font-size: 14px;
}
.switch {
  position: relative;
  flex: none;
  width: 48px;
  height: 28px;
  border: 0;
  border-radius: 14px;
  background: var(--line);
  cursor: pointer;
}
.switch::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--card);
  transition: transform 0.15s;
}
.switch[aria-checked='true'] {
  background: var(--ink);
}
.switch[aria-checked='true']::after {
  transform: translateX(20px);
}
.actions {
  display: flex;
  gap: 10px;
  margin-top: 20px;
}
.actions button {
  min-height: 50px;
  padding: 0 24px;
  border-radius: 12px;
  font-weight: 700;
  cursor: pointer;
}
.primary {
  border: 0;
  background: var(--on);
  color: #fff;
}
.primary:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.ghost {
  border: 1px solid var(--line);
  background: var(--card);
}
.error {
  margin: 12px 0 0;
  color: var(--danger);
  font-size: 13px;
}
.lock {
  padding: 14px;
  border-radius: 12px;
  background: var(--bg);
}
.notif {
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--card);
  font-size: 13px;
}
.notif p {
  margin: 2px 0 0;
}
.notif .app {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 4px;
  color: var(--mute);
  font-size: 12px;
}
.icon {
  padding: 0 4px;
  border-radius: 5px;
  background: var(--on);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
}
.lock + .sub {
  margin-top: 10px;
}
.steps {
  display: grid;
  grid-template-columns: 96px 1fr;
  gap: 6px 12px;
  margin: 0;
  font-size: 13px;
}
.steps dt {
  color: var(--mute);
}
.steps dd {
  margin: 0;
}
.item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-top: 1px solid var(--line);
  font-size: 14px;
}
.item:first-of-type {
  border-top: 0;
}
.item > div {
  flex: 1;
}
</style>
