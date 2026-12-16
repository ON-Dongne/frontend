<script setup>
import { ref, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { getMe, getMySearches, updateRadius } from '@/api/users'
import { useUserStore } from '@/stores/user'
import { monthDay } from '@/utils/format'
import AppTag from '@/components/common/AppTag.vue'
import AppButton from '@/components/common/AppButton.vue'
import RadiusPicker from '@/components/common/RadiusPicker.vue'

const router = useRouter()
const user = useUserStore()
const history = ref(null)

const RESULT = {
  ACTIVE: ['진행 중', 'on'],
  FOUND: ['발견', 'ok'],
  RELEASED: ['경보 해제', 'ok'],
}

onMounted(async () => {
  if (!user.me) user.setMe(await getMe())
  history.value = await getMySearches()
})

watch(
  () => user.radiusKm,
  (km, old) => old && updateRadius(km),
)

const logout = () => {
  localStorage.removeItem('accessToken')
  router.push({ name: 'onboard' })
}
</script>

<template>
  <div class="bar">
    <b>마이</b>
    <span class="sub">{{ user.me?.nickname }}</span>
  </div>

  <div v-if="history" class="card stats">
    <div>
      <div class="big">{{ history.totalCount }}회</div>
      <p class="sub">수색 참여</p>
    </div>
    <div>
      <div class="big">{{ Math.round(history.totalMinutes / 60) }}시간</div>
      <p class="sub">누적 수색</p>
    </div>
  </div>

  <h2 class="h">수색 기록</h2>
  <div v-for="s in history?.items" :key="s.sessionId" class="row">
    <span>
      {{ monthDay(s.startedAt) }}<br />
      <span class="sub">{{ s.alertName }} · {{ s.zoneName }} 구역</span>
    </span>
    <AppTag :tone="RESULT[s.result][1]">{{ RESULT[s.result][0] }}</AppTag>
  </div>

  <h2 class="h">알림 반경</h2>
  <RadiusPicker v-model="user.radiusKm" />

  <AppButton variant="ghost" class="mt" @click="logout">로그아웃</AppButton>
</template>

<style scoped>
.stats {
  display: flex;
  gap: 20px;
}
.stats .big {
  font-size: 30px;
}
.h {
  font-size: 16px;
  margin: 18px 0 4px;
}
</style>
