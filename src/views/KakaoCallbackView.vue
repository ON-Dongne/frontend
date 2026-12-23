<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { loginKakao } from '@/api/auth'
import { useUserStore } from '@/stores/user'
import { clearPendingAction } from '@/utils/pendingAction'
import { goRoot } from '@/utils/navigation'
import AppButton from '@/components/common/AppButton.vue'
import StatePanel from '@/components/common/StatePanel.vue'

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
  <StatePanel
    v-if="errorMessage"
    variant="error"
    heading-tag="h1"
    title="로그인을 마치지 못했어요"
    :description="errorMessage"
  >
    <AppButton variant="on" @click="goRoot(router, { name: 'home' })">
      홈으로 돌아가기
    </AppButton>
  </StatePanel>
  <StatePanel
    v-else
    variant="loading"
    heading-tag="h1"
    title="로그인을 확인하고 있어요"
    description="잠시만 기다려 주세요."
  />
</template>
