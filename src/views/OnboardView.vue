<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { updateRadius } from '@/api/users'
import { useUserStore } from '@/stores/user'
import { useGeolocation } from '@/composables/useGeolocation'
import AppButton from '@/components/common/AppButton.vue'
import RadiusPicker from '@/components/common/RadiusPicker.vue'

const router = useRouter()
const user = useUserStore()
const { denied, locate } = useGeolocation()
const radius = ref(user.radiusKm)
const asked = ref(false)

// 카카오 로그인(MEM-01)은 연동 전이라 바로 진행
async function start() {
  if (!asked.value) {
    asked.value = true
    await locate()
    if (denied.value) return
  }
  user.setMe(await updateRadius(radius.value))
  router.replace({ name: 'home' })
}
</script>

<template>
  <div class="onboard">
    <div class="logo"><span>ON</span>동네</div>
    <p class="lead">우리 동네에 실종경보가 뜨면<br />이웃이 함께 찾아요</p>

    <div class="card">
      <b>위치 권한이 필요해요</b>
      <p class="sub">반경 안의 실종경보만 알려드려요. 위치는 수색 중에만 기록돼요.</p>
    </div>

    <h2 class="h">알림 받을 반경</h2>
    <RadiusPicker v-model="radius" />

    <p v-if="denied" class="warn" role="alert">
      위치 권한이 없으면 주변 경보 알림과 수색 참여를 할 수 없어요. 설정에서 권한을 켜 주세요.
    </p>
    <AppButton variant="kakao" class="cta" @click="start">
      {{ denied ? '위치 없이 둘러보기' : '카카오로 시작하기' }}
    </AppButton>
  </div>
</template>

<style scoped>
.onboard {
  max-width: 480px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: 60px 18px 24px;
  background: var(--card);
}
.logo {
  font-size: 44px;
  font-weight: 800;
  line-height: 1;
}
.logo span {
  color: var(--on);
}
.lead {
  color: var(--mute);
  margin: 10px 0 30px;
}
.h {
  font-size: 16px;
  margin: 18px 0 0;
}
.warn {
  color: var(--danger);
  font-size: 13px;
  margin: 12px 0 0;
}
.cta {
  margin-top: 26px;
}
</style>
