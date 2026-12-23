<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { loginDemo } from '@/api/auth'
import { useUserStore } from '@/stores/user'
import { useToastStore } from '@/stores/toast'
import ModalSheet from './ModalSheet.vue'
import AppButton from './AppButton.vue'

const router = useRouter()
const user = useUserStore()
const toast = useToastStore()
const submitting = ref(false)
const errorText = ref('')

function close() {
  if (submitting.value) return
  errorText.value = ''
  user.closeLoginSheet()
}

function startKakaoLogin() {
  const { kakaoEnabled, kakaoClientId } = user.authConfig
  if (!kakaoEnabled || !kakaoClientId) {
    errorText.value = '카카오 로그인 설정이 연결되지 않았습니다.'
    return
  }
  const redirectUri = `${window.location.origin}/auth/kakao/callback`
  const params = new URLSearchParams({
    client_id: kakaoClientId,
    redirect_uri: redirectUri,
    response_type: 'code',
  })
  window.location.href = `https://kauth.kakao.com/oauth/authorize?${params}`
}

async function handleDemoLogin(role) {
  if (submitting.value) return
  submitting.value = true
  errorText.value = ''
  try {
    const authResult = await loginDemo({ role, slot: 1 })
    user.applyAuthResult(authResult)
    await user.consumePostLoginNavigation(router)
  } catch (err) {
    errorText.value = err.message || '시험용 로그인에 실패했습니다.'
    if (err?.status && err.status < 500) {
      toast.show(errorText.value, 'error')
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <ModalSheet :open="user.loginSheetOpen" label="참여 로그인 안내" @close="close">
    <div class="head">
      <h2 class="title">{{ user.loginReason || '로그인해 주세요' }}</h2>
      <button type="button" class="close-btn" aria-label="닫기" @click="close">닫기</button>
    </div>

    <ul class="promises">
      <li>수색하는 동안에만 위치를 기록해요</li>
      <li>다른 사람에게는 지나간 인원수만 보여요</li>
      <li>경보가 해제되면 이동 기록을 지워요</li>
    </ul>

    <p v-if="errorText" class="err" role="alert">{{ errorText }}</p>

    <AppButton
      variant="kakao"
      :disabled="submitting || !user.authConfig.kakaoEnabled"
      @click="startKakaoLogin"
    >
      카카오로 로그인하기
    </AppButton>
    <p v-if="user.authConfigLoaded && !user.authConfig.kakaoEnabled" class="hint">
      카카오 로그인 키가 아직 연결되지 않았습니다.
    </p>

    <AppButton variant="ghost" :disabled="submitting" @click="close">나중에 할게요</AppButton>

    <!-- 서버 설정으로 켠 환경에서만 카카오와 구분해 작게 보인다 (002 FR-004) -->
    <div
      v-if="user.authConfig.demoLoginEnabled"
      class="demo"
      role="group"
      aria-label="시연용 로그인"
    >
      <span>시연용 로그인</span>
      <button type="button" :disabled="submitting" @click="handleDemoLogin('USER')">시민</button>
      <button type="button" :disabled="submitting" @click="handleDemoLogin('ADMIN')">관리자</button>
    </div>
  </ModalSheet>
</template>

<style scoped>
.head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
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
.promises {
  display: grid;
  gap: 6px;
  margin: 8px 0 14px;
  padding-left: 18px;
  font-size: 15px;
}
.promises li::marker {
  color: var(--accent);
}
.err {
  margin: 0 0 8px;
  color: var(--danger);
  font-size: 13px;
}
.hint {
  margin: 6px 0 0;
  text-align: center;
  font-size: 12px;
  color: var(--mute);
}
.demo {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 8px;
  color: var(--mute);
  font-size: 13px;
}
.demo button {
  min-width: 56px;
  min-height: var(--tap);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.demo button:disabled {
  opacity: 0.5;
  cursor: default;
}
.demo button:focus-visible {
  outline: 2px solid var(--on);
}
</style>
