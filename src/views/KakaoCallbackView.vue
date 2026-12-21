<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { loginKakao } from '@/api/auth'
import { useUserStore } from '@/stores/user'
import { clearPendingAction } from '@/utils/pendingAction'
import AppButton from '@/components/common/AppButton.vue'

const route = useRoute()
const router = useRouter()
const user = useUserStore()
const errorMessage = ref('')

onMounted(async () => {
  const { code, error } = route.query
  if (error || !code) {
    clearPendingAction()
    errorMessage.value = '카카오 로그인이 취소되었거나 완료되지 않았습니다.'
    return
  }
  try {
    const authResult = await loginKakao({
      code: String(code),
      redirectUri: `${window.location.origin}/auth/kakao/callback`,
    })
    user.applyAuthResult(authResult)
    await user.consumePostLoginNavigation(router, { name: 'home' })
  } catch (err) {
    clearPendingAction()
    errorMessage.value = err.message || '카카오 로그인에 실패했습니다. 다시 시도해 주세요.'
  }
})
</script>

<template>
  <main class="solo">
    <template v-if="errorMessage">
      <h1 class="ttl">로그인을 마치지 못했어요</h1>
      <p class="sub">{{ errorMessage }}</p>
      <AppButton variant="on" class="mt" @click="router.replace({ name: 'home' })">
        홈으로 돌아가기
      </AppButton>
    </template>
    <template v-else>
      <h1 class="ttl">로그인 확인 중…</h1>
      <p class="sub">잠시만 기다려 주세요.</p>
    </template>
  </main>
</template>
