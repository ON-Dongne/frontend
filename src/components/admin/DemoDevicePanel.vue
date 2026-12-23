<script setup>
// 이 휴대폰으로 TEST 알림 받기 (007 FR-012). 모의 경보의 알림은 여기서 켠 휴대폰에만 간다
import { computed, ref } from 'vue'
import { usePushAlerts } from '@/composables/usePushAlerts'

const { state, place, openSheet, setDemo } = usePushAlerts()
const busy = ref(false)
const note = ref('')
const on = computed(() => Boolean(place.value?.demoDevice))

async function toggle() {
  if (busy.value) return
  busy.value = true
  note.value = ''
  try {
    await setDemo(!on.value)
  } catch (err) {
    note.value =
      err?.code === 'PUSH_DEVICE_NOT_FOUND'
        ? '서버에 이 휴대폰이 없어요. 마이에서 알림을 껐다가 다시 켜 주세요.'
        : '바꾸지 못했어요. 잠시 뒤 다시 눌러 주세요.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section v-if="state !== 'HIDDEN'" class="panel demo">
    <h2>시연 휴대폰</h2>
    <template v-if="state === 'ON'">
      <button
        type="button"
        role="switch"
        class="switch-row"
        :aria-checked="on"
        :disabled="busy"
        @click="toggle"
      >
        <b>이 휴대폰으로 TEST 알림 받기</b>
        <span class="value">
          {{ on ? '켜짐' : '꺼짐' }}
          <span class="switch" :class="{ on }" aria-hidden="true"></span>
        </span>
      </button>
      <p v-if="on">
        {{ place.short }} {{ place.radiusKm }}km 안에 모의 경보를 보내면 이 휴대폰에 [TEST] 알림이
        와요.
      </p>
      <p v-else>모의 경보의 알림은 여기서 켠 휴대폰에만 가요.</p>
      <p v-if="on" class="note">
        로그아웃해도 계속 받아요. 그만 받으려면 여기서 끄거나 마이에서 알림을 끄세요.
      </p>
      <p v-if="note" class="err-msg" role="alert">{{ note }}</p>
    </template>
    <p v-else-if="state === 'UNSUPPORTED'">이 브라우저에서는 알림을 받을 수 없어요.</p>
    <template v-else>
      <p>먼저 이 휴대폰에서 우리 동네 알림을 켜 주세요</p>
      <button v-if="state === 'OFF'" type="button" class="go" @click="openSheet">알림 켜기</button>
    </template>
  </section>
</template>

<style scoped>
.demo {
  display: grid;
  gap: 8px;
}
h2,
p {
  margin: 0;
}
h2 {
  font-size: 17px;
}
p {
  font-size: 14px;
}
.note {
  padding-top: 8px;
  border-top: 1px solid var(--line);
  color: var(--mute);
  font-size: 13px;
}
.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: var(--tap);
  padding: 0;
  border: 0;
  background: none;
  text-align: left;
  cursor: pointer;
}
.value {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}
.switch {
  width: 52px;
  height: 28px;
  padding: 3px;
  border-radius: 999px;
  background: var(--unknown);
}
.switch::after {
  display: block;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--on-fg);
  content: '';
  transition: transform 0.15s;
}
.switch.on {
  background: var(--ok);
}
.switch.on::after {
  transform: translateX(24px);
}
.go {
  min-height: 48px;
  border: 0;
  border-radius: 12px;
  background: var(--on);
  color: var(--on-fg);
  font-weight: 700;
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
button:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
</style>
