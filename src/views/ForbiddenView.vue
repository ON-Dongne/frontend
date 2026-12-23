<script setup>
import { useRouter } from 'vue-router'
import { goRoot } from '@/utils/navigation'
import AppButton from '@/components/common/AppButton.vue'
import StatePanel from '@/components/common/StatePanel.vue'

const router = useRouter()
</script>

<template>
  <StatePanel
    variant="error"
    heading-tag="h1"
    title="관리자 권한이 필요합니다"
    description="일반 시민 계정으로는 관리자 전용 화면에 들어갈 수 없습니다."
  >
    <AppButton variant="on" @click="goRoot(router, { name: 'home' })">
      홈으로 돌아가기
    </AppButton>
  </StatePanel>
</template>
