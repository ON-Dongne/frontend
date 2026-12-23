<script setup>
// 발길 범례 (008 contracts/frontend-components.md 3장). 견본은 지도에 그리는 선과 같은 모양이다
import { computed } from 'vue'

const props = defineProps({
  // ROADS면 골목길, CELLS면 네모 칸
  mode: { type: String, default: 'ROADS' },
  roadStatus: { type: String, default: null },
  showMine: { type: Boolean, default: false },
  showOffRoad: { type: Boolean, default: false },
})

const COUNTS = ['1~2명', '3~4명', '5명+']
const cells = computed(() => props.mode === 'CELLS')
// 정확한 목격 지점을 모르면 어디가 안 간 길인지 말할 수 없어 점선이 없다
const hasTodo = computed(() => !cells.value && props.roadStatus !== 'NO_EXACT_LOCATION')
</script>

<template>
  <div class="density-legend" role="note" aria-label="발길 범례">
    <ul>
      <li v-if="hasTodo"><i class="todo" aria-hidden="true"></i>안 간 길</li>
      <li v-for="(name, i) in COUNTS" :key="name">
        <i :class="[cells ? 'cell' : 'line', `level-${i + 1}`]" aria-hidden="true"></i>{{ name }}
      </li>
      <li v-if="showMine"><i class="mine" aria-hidden="true"></i>내 길</li>
      <li v-if="showOffRoad && !cells">
        <i class="off-road" aria-hidden="true"></i>길 표시가 없는 곳
      </li>
    </ul>
    <template v-if="hasTodo">
      <b>점선 길은 아직 발길이 확인되지 않았어요</b>
      <p>가까운 길은 진하게 보여요 · ON동네 이웃들의 기록이에요</p>
      <p>막혔거나 위험해 보이면 들어가지 말고 주변을 먼저 살펴 주세요</p>
    </template>
    <template v-else>
      <b v-if="cells">이 지역은 골목 표시를 할 수 없어 지나간 곳을 네모로 보여 드려요</b>
      <b v-else>정확한 목격 지점이 알려지지 않아 지나간 길만 보여요</b>
      <p>ON동네 이웃들의 기록이에요</p>
    </template>
  </div>
</template>

<style scoped>
.density-legend {
  color: var(--ink);
  font-size: 13px;
  line-height: 1.5;
  word-break: keep-all;
}
ul {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  margin: 0 0 4px;
  padding: 0;
  list-style: none;
}
li {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}
b {
  display: block;
  font-size: 14px;
}
p {
  margin: 0;
  color: var(--mute);
  font-size: 12px;
}
i {
  flex: none;
  width: 18px;
  border-radius: 99px;
}
.todo {
  height: 4px;
  background: repeating-linear-gradient(90deg, var(--road-todo) 0 8px, transparent 8px 10px);
}
.mine {
  height: 5px;
  background: var(--me);
}
.off-road {
  height: 12px;
  background: var(--density-1);
  opacity: 0.42;
}
.level-1 {
  height: 7px;
  border: 1px solid var(--density-1-edge);
  background: var(--density-1);
}
.level-2 {
  height: 9px;
  border: 1px solid var(--density-2-edge);
  background: var(--density-2);
}
.level-3 {
  height: 11px;
  border: 1px solid var(--density-3-edge);
  background: var(--density-3);
}
.cell {
  width: 14px;
  height: 14px;
  border-width: 2px;
  border-radius: 3px;
}
</style>
