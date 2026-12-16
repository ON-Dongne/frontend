<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { finishSearch } from '@/api/searches'
import { useSearchStore } from '@/stores/search'
import { useTimer } from '@/composables/useTimer'
import MapPlaceholder from '@/components/common/MapPlaceholder.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppTag from '@/components/common/AppTag.vue'

const route = useRoute()
const router = useRouter()
const search = useSearchStore()

// 주소로 바로 들어온 경우 보여줄 예시 세션
const DEMO = {
  sessionId: 0,
  zoneName: 'C-4',
  zoneCount: 5,
  startedAt: new Date(Date.now() - 754_000).toISOString(),
}
const session = computed(() => search.session ?? DEMO)
const { label: elapsed } = useTimer(session.value.startedAt)
const distanceKm = 0.8 // GPS 기록(SRC-05) 전까지 고정값

async function finish() {
  await finishSearch(session.value.sessionId)
  search.finish()
  router.push({ name: 'my' })
}
</script>

<template>
  <div class="bar">
    <b>{{ session.zoneName }} 구역 수색 중</b>
    <AppTag tone="ok">기록 중</AppTag>
  </div>
  <p class="sub" style="margin-top: -8px">
    이 구역에서 나 포함 {{ session.zoneCount + 1 }}명이 함께 수색 중
  </p>

  <div class="stats">
    <div>
      <div class="big">{{ elapsed }}</div>
      <p class="sub">경과 시간</p>
    </div>
    <div>
      <div class="big">{{ distanceKm }}<small>km</small></div>
      <p class="sub">이동 거리</p>
    </div>
  </div>

  <MapPlaceholder label="내 이동 경로">
    <svg viewBox="0 0 300 220" aria-hidden="true">
      <rect x="40" y="30" width="220" height="160" rx="10" fill="var(--gobg)" stroke="var(--go)" />
      <path
        d="M60 170 L60 60 L120 60 L120 160 L180 160 L180 60 L230 60 L230 120"
        fill="none"
        stroke="var(--me)"
        stroke-width="4"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <circle cx="230" cy="120" r="7" fill="var(--me)" stroke="#fff" stroke-width="3" />
    </svg>
  </MapPlaceholder>

  <AppButton variant="danger" href="tel:112">112 신고 연결 (발견했어요)</AppButton>
  <AppButton @click="router.push({ name: 'report', params: { id: route.params.id } })">
    비슷한 사람 제보하기
  </AppButton>
  <AppButton variant="ghost" @click="finish">수색 종료</AppButton>
</template>

<style scoped>
.stats {
  display: flex;
  gap: 24px;
  margin: 6px 0 12px;
}
.stats small {
  font-size: 18px;
}
</style>
