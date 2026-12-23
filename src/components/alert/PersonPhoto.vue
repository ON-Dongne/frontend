<script setup>
// 경보에 실린 사진. 없거나 불러오지 못하면 대체 이미지를 보인다 (001 FR-013). 크기는 쓰는 쪽에서 정한다
import { ref, computed, watch } from 'vue'

const PLACEHOLDER = '/images/person-placeholder.svg'

const props = defineProps({ url: { type: String, default: null } })
const emit = defineEmits(['broken'])

const failed = ref(false)
watch(
  () => props.url,
  () => (failed.value = false),
)
function onError() {
  if (failed.value || !props.url) return
  failed.value = true
  emit('broken')
}
const src = computed(() => (props.url && !failed.value ? props.url : PLACEHOLDER))
</script>

<template>
  <img class="person-photo" :src="src" alt="실종자 사진" @error="onError" />
</template>

<style scoped>
.person-photo {
  display: block;
  flex: none;
  border-radius: 12px;
  object-fit: cover;
  background: var(--bg);
}
</style>
