<script setup>
import { ref, computed, onMounted } from 'vue'
import { getMe } from '@/api/users'
import { getAlerts } from '@/api/alerts'
import { useUserStore } from '@/stores/user'
import { useGeolocation } from '@/composables/useGeolocation'
import { levelForRadius } from '@/utils/kakaoMap'
import KakaoMap from '@/components/common/KakaoMap.vue'
import AlertCard from '@/components/alert/AlertCard.vue'

const user = useUserStore()
const { coords } = useGeolocation()
const alerts = ref([])
const loading = ref(true)

const active = computed(() => alerts.value.filter((a) => a.status === 'ACTIVE'))
const nearestKm = computed(() => Math.min(...active.value.map((a) => a.distanceKm)))
const markers = computed(() => [
  { ...coords.value, type: 'me' },
  ...active.value.map((a) => ({ lat: a.lastSeenLat, lng: a.lastSeenLng, type: 'alert' })),
])

onMounted(async () => {
  if (!user.me) user.setMe(await getMe())
  alerts.value = await getAlerts({ ...coords.value, radius: user.radiusKm })
  loading.value = false
})
</script>

<template>
  <div class="bar">
    <b>{{ user.me?.dongName }}</b>
    <span class="sub">알림 반경 {{ user.radiusKm }}km</span>
  </div>

  <div v-if="active.length" class="banner">
    <span class="dot"></span>진행 중인 실종경보 {{ active.length }}건 · {{ nearestKm }}km
  </div>

  <KakaoMap
    class="mt"
    :center="coords"
    :level="levelForRadius(user.radiusKm)"
    :circle-km="user.radiusKm"
    :markers="markers"
    :height="220"
    :label="`반경 ${user.radiusKm}km`"
  />

  <p v-if="loading" class="sub mt">불러오는 중…</p>
  <p v-else-if="!alerts.length" class="sub mt">반경 안에 진행 중인 경보가 없어요</p>
  <AlertCard v-for="a in alerts" :key="a.alertId" :alert="a" />
</template>

<style scoped>
.banner {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 12px 14px;
  border-radius: var(--radius);
  background: var(--onbg);
  color: var(--on);
  font-size: 14px;
  font-weight: 700;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--on);
  animation: blink 1.4s infinite;
}
@keyframes blink {
  50% {
    opacity: 0.25;
  }
}
</style>
