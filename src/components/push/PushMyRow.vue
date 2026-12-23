<script setup>
// 마이의 우리 동네 알림 한 줄 (007 FR-006). 로그인과 관계없이 보인다
import { computed } from 'vue'
import { useUserStore } from '@/stores/user'
import { usePushAlerts } from '@/composables/usePushAlerts'
import PushOnNotice from './PushOnNotice.vue'

const user = useUserStore()
const { state, place, justOn, openSheet } = usePushAlerts()

const detail = computed(() => {
  if (state.value === 'ON') return `${place.value.short} · ${place.value.radiusKm}km`
  if (state.value === 'UNSUPPORTED') return '이 브라우저에서는 받을 수 없어요'
  if (state.value === 'BLOCKED') return '폰에서 알림이 꺼져 있어요'
  if (state.value === 'NEEDS_INSTALL') return '홈 화면에 추가하면 켤 수 있어요'
  return user.isAuthenticated ? '경보가 뜨면 알려 드려요' : '로그인하지 않아도 켤 수 있어요'
})
const canOpen = computed(() => state.value === 'ON' || state.value === 'OFF')
</script>

<template>
  <template v-if="state !== 'HIDDEN'">
    <component
      :is="canOpen ? 'button' : 'div'"
      :type="canOpen ? 'button' : undefined"
      class="card push-row"
      @click="openSheet"
    >
      <span class="text">
        <b>우리 동네 알림</b>
        <span class="sub">{{ detail }}</span>
      </span>
      <span v-if="canOpen" class="state" :class="{ live: state === 'ON' }">
        {{ state === 'ON' ? '켜짐' : '켜기' }} <span aria-hidden="true">›</span>
      </span>
    </component>
    <PushOnNotice v-if="state === 'ON' && justOn" />
  </template>
</template>

<style scoped>
.push-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: var(--tap);
  margin: 16px 0 10px;
  text-align: left;
}
button.push-row {
  cursor: pointer;
}
.push-row:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.text {
  display: grid;
  gap: 2px;
  overflow-wrap: anywhere;
}
.state {
  flex: none;
  color: var(--on-ink);
  font-weight: 700;
}
.state.live {
  color: var(--ok);
}
</style>
