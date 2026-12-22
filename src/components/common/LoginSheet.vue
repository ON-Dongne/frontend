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
      <h2 class="title">참여하려면 로그인이 필요해요</h2>
      <button type="button" class="close-btn" aria-label="닫기" @click="close">닫기</button>
    </div>
    <p v-if="user.loginReason" class="reason">{{ user.loginReason }}</p>

    <ul class="promises">
      <li>위치 정보는 <strong>수색 진행 중에만</strong> 연속으로 수집합니다.</li>
      <li>수색이 끝나면 <strong>구간별 참여 인원 수로만</strong> 합산합니다.</li>
      <li>경보가 해제되면 <strong>원래 이동 기록을 즉시 파기</strong>합니다.</li>
    </ul>

    <p v-if="errorText" class="err" role="alert">{{ errorText }}</p>

    <AppButton
      variant="kakao"
      :disabled="submitting || !user.authConfig.kakaoEnabled"
      @click="startKakaoLogin"
    >
      카카오로 로그인하기
    </AppButton>
    <p v-if="!user.authConfig.kakaoEnabled" class="hint">
      카카오 로그인 키가 아직 연결되지 않았습니다.
    </p>

    <div v-if="user.authConfig.demoLoginEnabled" class="demo-box">
      <span class="demo-label">시연 및 시험용 로그인</span>
      <div class="demo-actions">
        <button type="button" class="demo-btn" :disabled="submitting" @click="handleDemoLogin('USER')">
          시민
        </button>
        <button type="button" class="demo-btn" :disabled="submitting" @click="handleDemoLogin('ADMIN')">
          관리자
        </button>
      </div>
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
  min-width: var(--tap);
  min-height: var(--tap);
  padding: 0 10px;
  border: 0;
  background: transparent;
  color: var(--mute);
  font-size: 14px;
  cursor: pointer;
}
.reason {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--brand);
  font-weight: 600;
}
.promises {
  margin: 14px 0;
  padding: 12px 14px 12px 28px;
  border-radius: var(--radius);
  background: var(--bg);
  font-size: 13px;
  line-height: 1.6;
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
.demo-box {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.demo-label {
  font-size: 12px;
  color: var(--mute);
}
.demo-actions {
  display: flex;
  gap: 8px;
}
.demo-btn {
  min-width: 64px;
  min-height: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--bg);
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.demo-btn:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
