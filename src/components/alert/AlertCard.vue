<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import AppTag from '@/components/common/AppTag.vue'
import { personLabel, timeAgo } from '@/utils/format'

const props = defineProps({ alert: { type: Object, required: true } })

const active = computed(() => props.alert.status === 'ACTIVE')
const outfit = computed(() => {
  const a = props.alert.appearance
  return a ? [a.top, a.bottom, a.shoes].filter(Boolean).join(' · ') : ''
})
</script>

<template>
  <RouterLink
    v-if="active"
    :to="{ name: 'alert-detail', params: { id: alert.alertId } }"
    class="card"
  >
    <div class="head">
      <b>{{ personLabel(alert.missingPerson) }}</b>
      <span class="sub">{{ timeAgo(alert.issuedAt) }}</span>
    </div>
    <p class="sub">{{ outfit }}</p>
    <div class="tags">
      <AppTag>{{ alert.distanceKm }}km</AppTag>
      <AppTag tone="ok">{{ alert.searcherCount }}명 수색 중</AppTag>
    </div>
  </RouterLink>

  <!-- 해제된 경보는 실종자 정보가 삭제된다 (PRV-01) -->
  <div v-else class="card done">
    <div class="head">
      <b>{{ alert.lastSeenAddr }}</b>
      <span class="sub">{{ timeAgo(alert.releasedAt) }}</span>
    </div>
    <p class="sub">경보 해제 · 실종자 정보 삭제됨</p>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 10px;
}
.done {
  opacity: 0.6;
}
</style>
