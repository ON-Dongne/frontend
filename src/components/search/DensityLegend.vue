<script setup>
// 발길 밀집도 범례 (004 FR-003). 지도 아래에 두고, 관제 지도에서는 DensityLayer가 지도 위에 얹는다
defineProps({ showMine: { type: Boolean, default: false } })

const LEVELS = ['안 감', '1~2명', '3~4명', '5명+']
</script>

<template>
  <div class="density-legend" role="note" aria-label="발길 밀집도 범례">
    <p class="legend-title">많이 지나간 길일수록 진하게 보여요</p>
    <div class="legend-items">
      <span v-for="(name, i) in LEVELS" :key="name" class="legend-item">
        <i class="swatch" :class="`swatch-${i}`" aria-hidden="true"></i>
        {{ name }}
      </span>
      <span v-if="showMine" class="legend-item">
        <i class="mine" aria-hidden="true"></i>
        내 길
      </span>
    </div>
  </div>
</template>

<style scoped>
.density-legend {
  color: var(--ink);
}
.legend-title {
  margin: 0 0 4px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
}
.legend-items {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  font-size: 12px;
  color: var(--mute);
}
.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.swatch {
  display: inline-block;
  width: 12px;
  height: 12px;
  border-radius: 3px;
  border: 1px solid var(--line);
}
.swatch-0 {
  background: var(--card);
  border-color: var(--mute);
}
.swatch-1 {
  background: var(--density-1);
  border-color: var(--density-2);
}
.swatch-2 {
  background: var(--density-2);
  border-color: var(--go);
}
.swatch-3 {
  background: var(--density-3);
  border-color: var(--density-3);
}
.mine {
  width: 16px;
  height: 4px;
  border-radius: 2px;
  background: var(--me);
}
</style>
