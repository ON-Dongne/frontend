<script setup>
import { useRouter } from 'vue-router'
import AppButton from '@/components/common/AppButton.vue'

const router = useRouter()
</script>

<template>
  <main class="solo">
    <h1 class="ttl">관리자 권한이 필요합니다</h1>
    <p class="sub">일반 시민 계정으로는 관리자 전용 화면에 들어갈 수 없습니다.</p>
    <AppButton variant="on" class="mt" @click="router.replace({ name: 'home' })">
      홈으로 돌아가기
    </AppButton>
  </main>
</template>
