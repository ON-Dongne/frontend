<script setup>
import AppSpinner from '@/components/common/AppSpinner.vue'
import DensityLegend from '@/components/search/DensityLegend.vue'
import SkeletonBar from './SkeletonBar.vue'

defineProps({ mapHeight: { type: Number, required: true } })
</script>

<template>
  <div role="status">
    <h1 class="sr-only">수색 현황</h1>
    <span class="sr-only">수색 현황을 불러오는 중</span>
    <div class="target">
      <SkeletonBar :w="44" :h="44" :r="12" />
      <div class="who">
        <SkeletonBar :w="112" :h="18" />
        <SkeletonBar :w="86" :h="14" />
      </div>
    </div>
    <div class="map" :style="{ height: `${mapHeight}px` }">
      <AppSpinner :size="32" label="지도를 불러오는 중" />
    </div>
    <DensityLegend class="legend" />
    <SkeletonBar class="note" :w="230" :h="16" />
    <SkeletonBar class="note" w="90%" :h="14" />
    <SkeletonBar class="join" :h="52" :r="14" />
  </div>
</template>

<style scoped>
.target {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 8px 0 12px;
}
.who {
  display: grid;
  gap: 7px;
}
.map {
  display: grid;
  place-items: center;
  border-radius: var(--radius-lg);
  background: var(--map-bg);
}
.legend {
  margin-top: 10px;
}
.note {
  margin-top: 10px;
}
.join {
  margin-top: 20px;
}
</style>
