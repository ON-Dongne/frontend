<script setup>
// 홈 경보 카드 (001 FR-013). 목록 응답(contracts/alerts.md)은 진행 중 경보만 담는다.
// featured면 맨 앞 경보를 크게, 아니면 한 줄로 보인다. 위치 없이 불러온 목록은 거리를 숨긴다.
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import TestBadge from '@/components/alert/TestBadge.vue'
import SourceBadge from '@/components/alert/SourceBadge.vue'
import PersonPhoto from '@/components/alert/PersonPhoto.vue'
import { personLabel, timeAgo, distanceText } from '@/utils/format'
import { precisionBadge } from '@/utils/coordPrecision'

const props = defineProps({
  alert: { type: Object, required: true },
  featured: { type: Boolean, default: false },
})

const tags = computed(() => props.alert.appearanceTags ?? [])
const place = computed(() =>
  [
    props.alert.lastSeenAddr || '장소 미상',
    props.alert.distanceKm != null && distanceText(props.alert.distanceKm),
    precisionBadge(props.alert.coordPrecision),
  ]
    .filter(Boolean)
    .join(' · '),
)
const OUTFIT_NOTE = { PENDING: '옷차림을 정리하고 있어요', FAILED: '옷차림은 경보 원문에서 봐 주세요' }
const outfitNote = computed(
  () => OUTFIT_NOTE[props.alert.extractStatus] ?? '경보에 옷차림이 없어요',
)
</script>

<template>
  <RouterLink
    :to="{ name: 'alert-detail', params: { id: alert.alertId } }"
    :class="featured ? 'card featured' : 'item'"
  >
    <PersonPhoto class="photo" :url="alert.missingPerson?.photoUrl" />
    <div class="body">
      <div class="head">
        <b class="name">{{ personLabel(alert.missingPerson) }}</b>
        <TestBadge v-if="alert.isTest" />
        <SourceBadge v-else :sources="alert.sources" />
      </div>
      <p class="place">{{ place }}</p>
      <p v-if="featured" class="sub">{{ timeAgo(alert.issuedAt) }} 발령</p>
      <ul v-if="featured && tags.length" class="outfit">
        <li v-for="t in tags" :key="t">{{ t }}</li>
      </ul>
      <p v-else class="outfit-line">{{ tags.length ? tags.join(' · ') : outfitNote }}</p>
    </div>
    <span v-if="featured" class="cta">옷차림 보기</span>
    <span v-else class="arrow" aria-hidden="true">›</span>
  </RouterLink>
</template>

<style scoped>
.item,
.featured {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 12px;
  align-items: center;
  color: inherit;
  text-decoration: none;
}
.item {
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}
.item:focus-visible,
.featured:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.featured {
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
  padding: 12px;
}
.photo {
  width: 56px;
  height: 56px;
}
.featured .photo {
  width: 96px;
  height: 120px;
}
.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
}
/* 이름이 길어도 성별·나이가 말줄임으로 잘리지 않게 줄을 바꾼다 (FR-024) */
.name {
  min-width: 0;
  font-size: 15px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.featured .name {
  font-size: 17px;
}
.head :deep(.test),
.head :deep(.source) {
  flex: none;
  max-width: 50%;
  margin-top: 1px;
}
.place,
.outfit-line {
  margin: 2px 0 0;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.place {
  color: var(--mute);
}
.featured .place {
  font-size: 14px;
  color: var(--ink);
}
.outfit {
  display: grid;
  gap: 2px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
  font-size: 15px;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.cta {
  grid-column: 1 / -1;
  display: grid;
  place-items: center;
  min-height: var(--tap);
  border-radius: var(--radius);
  background: var(--on);
  color: var(--on-fg);
  font-weight: 700;
}
.arrow {
  color: var(--mute);
  font-size: 22px;
}
</style>
