<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getAlert } from '@/api/alerts'
import { getZones, joinZone } from '@/api/zones'
import { useSearchStore } from '@/stores/search'
import KakaoMap from '@/components/common/KakaoMap.vue'
import BottomSheet from '@/components/common/BottomSheet.vue'
import AppButton from '@/components/common/AppButton.vue'
import ZoneGrid from '@/components/search/ZoneGrid.vue'
import ZoneLegend from '@/components/search/ZoneLegend.vue'

const route = useRoute()
const router = useRouter()
const search = useSearchStore()

const alert = ref(null)
const zones = ref([])
const selectedId = ref(16) // C-4
const joining = ref(false)

const selected = computed(() => zones.value.find((z) => z.zoneId === selectedId.value))
const lastSeen = computed(() => ({ lat: alert.value.lastSeenLat, lng: alert.value.lastSeenLng }))

// 실종 지점은 격자 정중앙
const distanceM = (z) =>
  Math.round((Math.hypot(z.rowIdx - 2.5, z.colIdx - 2.5) * z.sizeM) / 10) * 10
const area = (z) => `약 ${((z.sizeM * z.sizeM) / 10000).toFixed(1)}만㎡`

const message = computed(() => {
  const n = selected.value?.searcherCount ?? 0
  if (n === 0) return '아직 아무도 없어요 · 먼저 가 주시면 좋아요'
  if (n < 3) return `지금 ${n}명이 수색 중이에요 · 함께 볼 수 있어요`
  return `지금 ${n}명이 수색 중이에요 · 사람이 적은 구역도 둘러봐 주세요`
})

onMounted(async () => {
  search.alertId = Number(route.params.id)
  ;[alert.value, zones.value] = await Promise.all([
    getAlert(route.params.id),
    getZones(route.params.id),
  ])
})

async function join() {
  joining.value = true
  const session = await joinZone(selectedId.value)
  search.start({
    ...session,
    alertId: search.alertId,
    zoneName: selected.value.name,
    zoneCount: selected.value.searcherCount,
  })
  router.push({ name: 'searching', params: { id: route.params.id } })
}
</script>

<template>
  <div class="bar">
    <RouterLink :to="{ name: 'alert-detail', params: { id: route.params.id } }" class="back">
      ← {{ alert?.missingPerson?.nameMasked ?? '경보' }}
    </RouterLink>
    <span class="sub">실시간 · {{ alert?.searcherCount ?? 0 }}명</span>
  </div>

  <h1 class="ttl" style="font-size: 19px">수색할 구역을 골라주세요</h1>
  <p class="sub">여러 명이 같은 구역을 함께 볼 수 있어요</p>

  <KakaoMap
    v-if="alert"
    class="mt"
    :center="lastSeen"
    :level="5"
    :height="320"
    :zones="zones"
    :selected-id="selectedId"
    :markers="[{ ...lastSeen, type: 'alert' }]"
    @select-zone="selectedId = $event"
  >
    <ZoneGrid :zones="zones" :selected-id="selectedId" @select="selectedId = $event" />
  </KakaoMap>
  <ZoneLegend />
  <div class="spacer"></div>

  <BottomSheet v-if="selected">
    <b>{{ selected.name }} 구역</b>
    <span class="sub"> · 실종 지점에서 {{ distanceM(selected) }}m · {{ area(selected) }}</span>
    <p class="sub">{{ message }}</p>
    <AppButton variant="on" :disabled="joining" @click="join">여기는 내가 볼게요</AppButton>
  </BottomSheet>
</template>

<style scoped>
.spacer {
  height: 150px;
}
</style>
