<script setup>
import { ref, onMounted } from 'vue'
import { getAlerts } from '@/api/alerts'
import MapPlaceholder from '@/components/common/MapPlaceholder.vue'

const alerts = ref([])
const loading = ref(true)

onMounted(async () => {
  try {
    alerts.value = (await getAlerts({})) ?? []
  } catch {
    alerts.value = []
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="bar">
    <b>수색 현황</b>
    <span class="sub">공개 합산 지도</span>
  </div>

  <p v-if="loading" class="sub">불러오는 중…</p>
  <div v-else-if="!alerts.length" class="card empty">
    <p class="ttl" style="font-size: 16px">현재 진행 중인 경보가 없습니다</p>
    <p class="sub">진행 중인 실종경보가 뜨면 이곳에서 합산 수색 현황을 볼 수 있어요.</p>
  </div>
  <template v-else>
    <p class="sub">진행 중 경보 {{ alerts.length }}건 · 구간별 발길 밀집도는 추후 연결됩니다.</p>
    <MapPlaceholder class="mt" :height="240" label="합산 수색 현황 지도" />
  </template>
</template>
