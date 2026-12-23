<script setup>
// 바로 켤 수 없는 휴대폰에 할 일을 알려 준다 (007 FR-018). 아이폰은 홈 화면에 추가하는 순서, 막은 휴대폰은 다시 켜는 방법
import { computed, ref } from 'vue'
import { usePushAlerts } from '@/composables/usePushAlerts'
import ModalSheet from '@/components/common/ModalSheet.vue'
import AppButton from '@/components/common/AppButton.vue'

const { sheet, env, state, refreshPermission, showSheet, closeSheet } = usePushAlerts()
const install = computed(() => sheet.value === 'install')
const still = ref(false)

const how = computed(() => {
  if (env.ios) return ['설정 앱에서 알림을 누르고', 'ON동네의 알림 허용을 켜 주세요']
  if (env.standalone) return ['홈 화면의 ON동네를 길게 눌러', '앱 정보에서 알림을 켜 주세요']
  return ['주소창 왼쪽 버튼을 누르고', '권한에서 알림을 허용으로 바꿔 주세요']
})

function retry() {
  refreshPermission()
  still.value = state.value === 'BLOCKED'
  if (!still.value) showSheet('setup')
}
</script>

<template>
  <ModalSheet
    open
    :label="install ? '홈 화면에 추가하는 방법' : '알림 켜는 방법'"
    @close="closeSheet"
  >
    <div class="head">
      <h2>{{ install ? '아이폰은 한 단계가 더 있어요' : '폰에서 알림이 꺼져 있어요' }}</h2>
      <button type="button" class="close-btn" @click="closeSheet">닫기</button>
    </div>

    <template v-if="install">
      <p class="lead">홈 화면에 추가해야 알림을 받을 수 있어요</p>
      <ol>
        <li>
          <span class="no" aria-hidden="true">1</span>
          <span class="step">
            <b>공유 버튼을 눌러요</b>
            <span class="sub">안 보이면 점 세 개 버튼 안에 있어요</span>
          </span>
          <svg viewBox="0 0 24 32" aria-hidden="true">
            <path d="M12 21V3M6.5 8.5 12 3l5.5 5.5M7 14H3v15h18V14h-4" />
          </svg>
        </li>
        <li>
          <span class="no" aria-hidden="true">2</span>
          <span class="step">
            <b>홈 화면에 추가를 눌러요</b>
            <span class="sub">목록을 아래로 내리면 있어요</span>
          </span>
          <svg viewBox="0 0 24 32" aria-hidden="true">
            <rect x="3" y="7" width="18" height="18" rx="4" />
            <path d="M12 11.5v9M7.5 16h9" />
          </svg>
        </li>
        <li>
          <span class="no" aria-hidden="true">3</span>
          <span class="step">
            <b>홈 화면의 ON동네를 열어요</b>
            <span class="sub">거기서 알림 켜기를 누르면 끝나요</span>
          </span>
          <img src="/favicon.png" width="24" height="24" alt="" />
        </li>
      </ol>
      <AppButton variant="on" @click="closeSheet">알았어요</AppButton>
    </template>

    <template v-else>
      <p class="lead">켜 두면 우리 동네 경보를 바로 알 수 있어요</p>
      <div class="guide">
        <b>이 휴대폰에서 켜는 방법</b>
        <p>{{ how[0] }}<br />{{ how[1] }}</p>
      </div>
      <p v-if="still" class="err-msg" role="alert">아직 꺼져 있어요. 바꾼 뒤 다시 눌러 주세요.</p>
      <AppButton variant="on" @click="retry">설정을 바꿨어요. 다시 켜기</AppButton>
    </template>

    <AppButton variant="ghost" @click="closeSheet">알림 없이 볼게요</AppButton>
  </ModalSheet>
</template>

<style scoped>
.head {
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
.lead {
  margin: 0 0 12px;
  font-size: 15px;
}
ol {
  display: grid;
  gap: 8px;
  margin: 0 0 16px;
  padding: 0;
  list-style: none;
}
li,
.guide {
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--bg);
}
li {
  display: flex;
  align-items: center;
  gap: 14px;
}
.no {
  display: grid;
  flex: none;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--on);
  color: var(--on-fg);
  font-weight: 700;
}
.step {
  display: grid;
  flex: 1;
}
svg {
  flex: none;
  width: 24px;
  height: 32px;
  fill: none;
  stroke: var(--on-ink);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.guide {
  margin-bottom: 12px;
  font-size: 15px;
}
.guide p {
  margin: 4px 0 0;
}
</style>
