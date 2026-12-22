<script setup>
// 수집 경보의 출처 표시 (003 FR-005). 같은 사건으로 묶인 두 출처는 함께 보인다.
// TEST 경보에는 붙이지 않는다(TEST 배지가 따로 있다).
import { computed } from 'vue'

const NAMES = { DISASTER_SMS: '긴급재난문자', SAFE182: '안전Dream' }

const props = defineProps({ sources: { type: Array, default: () => [] } })

const label = computed(() =>
  props.sources
    .map((s) => NAMES[s])
    .filter(Boolean)
    .join('·'),
)
</script>

<template>
  <span v-if="label" class="source" :aria-label="`출처 ${label}`">{{ label }}</span>
</template>

<style scoped>
.source {
  display: inline-block;
  max-width: 100%;
  padding: 1px 6px;
  border: 1px solid var(--line);
  border-radius: 6px;
  color: var(--mute);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
</style>
