<script setup>
// 시연용 이웃 발길 (004 FR-027). TEST 경보에만 넣고 뺄 수 있다. 서버도 실제 경보면 거부한다.
// 목격 지점 서쪽에 모아 넣어, 동쪽에는 아직 안 간 길이 남게 한다.
import { computed, ref, watch } from 'vue'
import { injectSyntheticTracks, deleteSyntheticTracks } from '@/api/density'
import { useToastStore } from '@/stores/toast'
import { personLabel } from '@/utils/format'

const WEST_LNG = 0.0017 // 약 150m
const RADIUS_M = 120

const props = defineProps({
  alerts: { type: Array, default: () => [] },
})

const toast = useToastStore()
const alertId = ref(null)
const people = ref(8)
const points = ref(60)
const busy = ref(false)
const result = ref('')

const target = computed(() => props.alerts.find((a) => a.alertId === alertId.value) ?? null)
watch(
  () => props.alerts,
  (list) => {
    if (!target.value) alertId.value = list[0]?.alertId ?? null
  },
  { immediate: true },
)
watch(alertId, () => (result.value = ''))

const clamp = (v, min, max, fallback) => Math.min(max, Math.max(min, Number(v) || fallback))

async function run(task) {
  if (!target.value || busy.value) return
  busy.value = true
  try {
    result.value = await task(target.value)
  } catch (err) {
    toast.show(err?.message || '처리하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error')
  } finally {
    busy.value = false
  }
}

const inject = () =>
  run(async (a) => {
    const res = await injectSyntheticTracks(a.alertId, {
      participantCount: clamp(people.value, 1, 500, 8),
      pointsPerParticipant: clamp(points.value, 2, 200, 60),
      centerLat: a.lastSeenLat,
      centerLng: a.lastSeenLng - WEST_LNG,
      radiusM: RADIUS_M,
    })
    return `이웃 ${res.participantCount}명의 발길을 넣었어요. (${res.elapsedMs}ms)`
  })

const remove = () =>
  run(async (a) => {
    const res = await deleteSyntheticTracks(a.alertId)
    return `시연용 이웃 ${res.deletedSyntheticSessions}명의 발길을 뺐어요.`
  })
</script>

<template>
  <section class="synthetic" aria-label="시연용 이웃 발길">
    <h2>시연용 이웃 발길</h2>
    <p v-if="!alerts.length" class="note">모의 경보가 있을 때 쓸 수 있어요.</p>
    <template v-else>
      <p class="note">모의 경보에만 넣을 수 있고, 실제 이웃의 기록과 따로 저장돼요.</p>
      <label class="wide">
        <span>모의 경보</span>
        <select v-model="alertId">
          <option v-for="a in alerts" :key="a.alertId" :value="a.alertId">
            {{ personLabel(a.missingPerson) }} · #{{ a.alertId }}
          </option>
        </select>
      </label>
      <div class="pair">
        <label>
          <span>이웃 수 (1~500)</span>
          <input v-model.number="people" type="number" min="1" max="500" />
        </label>
        <label>
          <span>한 사람당 점 수 (2~200)</span>
          <input v-model.number="points" type="number" min="2" max="200" />
        </label>
      </div>
      <div class="pair">
        <button type="button" class="main" :disabled="busy" @click="inject">넣기</button>
        <button type="button" :disabled="busy" @click="remove">빼기</button>
      </div>
      <p v-if="result" class="done" role="status">
        {{ result }}
        <RouterLink :to="{ name: 'admin', query: { alert: alertId } }">지도에서 보기</RouterLink>
      </p>
    </template>
  </section>
</template>

<style scoped>
.synthetic {
  display: grid;
  gap: 10px;
}
h2 {
  margin: 0;
  font-size: 17px;
}
.note,
.done {
  margin: 0;
  color: var(--mute);
  font-size: 13px;
}
.done {
  color: var(--ink);
  font-size: 14px;
}
.done a {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap);
  color: var(--on-ink);
  font-weight: 700;
}
label {
  display: grid;
  gap: 4px;
  min-width: 0;
  color: var(--mute);
  font-size: 13px;
}
.pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
select,
input {
  width: 100%;
  min-height: var(--tap);
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--ink);
  font: inherit;
  font-size: 15px;
}
button {
  min-height: var(--tap);
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--ink);
  font-weight: 700;
  cursor: pointer;
}
button.main {
  border-color: var(--on);
  background: var(--on);
  color: var(--on-fg);
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
select:focus-visible,
input:focus-visible,
button:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
</style>
