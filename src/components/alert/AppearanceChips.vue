<script setup>
import { computed } from 'vue'

const props = defineProps({ appearance: { type: Object, default: null } })

const chips = computed(() => {
  const a = props.appearance
  if (!a) return []
  return [
    ['키', a.heightCm && `${a.heightCm}cm`],
    ['체형', a.bodyType],
    ['상의', a.top],
    ['하의', a.bottom],
    ['신발', a.shoes],
    ['특징', a.features],
  ].filter(([, v]) => v)
})
</script>

<template>
  <ul class="chips">
    <li v-for="[k, v] in chips" :key="k" class="chip">
      <i>{{ k }}</i>{{ v }}
    </li>
  </ul>
</template>

<style scoped>
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 10px 0;
  padding: 0;
  list-style: none;
}
.chip {
  font-size: 13px;
  padding: 5px 10px;
  border-radius: 99px;
  background: var(--bg);
}
.chip i {
  font-style: normal;
  color: var(--mute);
  margin-right: 4px;
}
</style>
