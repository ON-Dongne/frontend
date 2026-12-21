<script setup>
// 홈 경보 카드 (001 FR-013). 목록 응답(contracts/alerts.md)은 진행 중 경보만 담는다.
// 사진이 없거나 불러오지 못하면 대체 이미지, 위치 없이 불러온 목록은 거리를 숨긴다.
import { ref, computed, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AppTag from '@/components/common/AppTag.vue'
import TestBadge from '@/components/alert/TestBadge.vue'
import { personLabel, timeAgo } from '@/utils/format'

const PLACEHOLDER = '/images/person-placeholder.svg'

const props = defineProps({ alert: { type: Object, required: true } })

const photoFailed = ref(false)
watch(
  () => props.alert.missingPerson?.photoUrl,
  () => (photoFailed.value = false),
)

const photo = computed(() => {
  const url = props.alert.missingPerson?.photoUrl
  return url && !photoFailed.value ? url : PLACEHOLDER
})
const tags = computed(() => props.alert.appearanceTags ?? [])
const outfitNote = computed(() => {
  if (tags.value.length) return ''
  return props.alert.extractStatus === 'PENDING' ? '인상착의 정리 중' : '인상착의 미상'
})
</script>

<template>
  <RouterLink :to="{ name: 'alert-detail', params: { id: alert.alertId } }" class="card item">
    <img
      class="photo"
      :src="photo"
      alt="실종자 사진"
      width="64"
      height="64"
      @error="photoFailed = true"
    />
    <div class="body">
      <div class="head">
        <b class="name">{{ personLabel(alert.missingPerson) }}</b>
        <TestBadge v-if="alert.isTest" />
        <span class="sub when">{{ timeAgo(alert.issuedAt) }}</span>
      </div>
      <p class="sub place">{{ alert.lastSeenAddr }}</p>
      <div class="tags">
        <AppTag v-if="alert.distanceKm != null">{{ alert.distanceKm }}km</AppTag>
        <AppTag v-for="t in tags" :key="t" tone="ok">{{ t }}</AppTag>
        <span v-if="outfitNote" class="sub">{{ outfitNote }}</span>
      </div>
    </div>
  </RouterLink>
</template>

<style scoped>
.item {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  min-height: var(--tap);
}
.photo {
  flex: none;
  width: 64px;
  height: 64px;
  border-radius: 12px;
  object-fit: cover;
  background: var(--bg);
}
.body {
  flex: 1;
  min-width: 0;
}
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
}
.name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.when {
  margin-left: auto;
  white-space: nowrap;
}
.place {
  margin-top: 2px;
  overflow-wrap: anywhere;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin-top: 8px;
}
</style>
