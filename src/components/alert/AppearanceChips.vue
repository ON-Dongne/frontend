<script setup>
// 착의 칩 (001 FR-010, FR-016). 여섯 항목을 늘 다 보여 주고, 근거가 없는 항목은 회색 "신발 미상"처럼 쓴다.
// 체형은 세 단계에 맞지 않아도 원문 표현(bodyType.text)을 그대로 보여 준다(clarify Q5).
import { computed } from 'vue'

const props = defineProps({ appearance: { type: Object, default: null } })

const STATUS = { PENDING: '추출 중', FAILED: '추출 실패' }
const status = computed(() => STATUS[props.appearance?.extractStatus])

const chips = computed(() => {
  const a = props.appearance
  return [
    ['키', a?.heightCm && `${a.heightCm}cm`],
    ['체형', a?.bodyType?.text],
    ['상의', a?.top?.text],
    ['하의', a?.bottom?.text],
    ['신발', a?.shoes?.text],
    ['특징', a?.features],
  ]
})
</script>

<template>
  <ul class="chips">
    <li v-if="status" class="chip status">{{ status }}</li>
    <li v-for="[k, v] in chips" :key="k" class="chip" :class="{ unknown: !v }">
      {{ v || `${k} 미상` }}
    </li>
  </ul>
</template>

<style scoped>
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.chip {
  font-size: 13px;
  padding: 5px 10px;
  border-radius: 99px;
  background: var(--bg);
  overflow-wrap: anywhere;
}
.unknown {
  color: var(--mute);
}
.status {
  background: var(--onbg);
  color: var(--on);
}
</style>
