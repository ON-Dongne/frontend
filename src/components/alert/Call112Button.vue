<script setup>
// 112 안전 안내를 여는 버튼 (004 FR-018). 전화를 바로 걸지 않는다. TEST 경보의 발신 차단은 시트가 맡는다
import { ref, computed } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import Safety112Sheet from '@/components/alert/Safety112Sheet.vue'

const props = defineProps({ alert: { type: Object, default: null } })

const open = ref(false)
const isTest = computed(() => Boolean(props.alert?.isTest || props.alert?.source === 'TEST'))
</script>

<template>
  <div>
    <AppButton variant="danger" class="call" @click="open = true">
      <slot>112에 전화하기</slot>
    </AppButton>
    <Safety112Sheet
      :open="open"
      :is-test="isTest"
      :alert="alert"
      :source-label="alert?.sourceLabel ?? ''"
      @close="open = false"
    />
  </div>
</template>

<style scoped>
.call {
  min-height: 52px;
  margin-top: 0;
}
</style>
