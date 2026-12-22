<script setup>
// 사건 연결 탭 (003 FR-019a). 안전Dream 경보와 긴급재난문자 경보 하나씩을 골라 같은 사건으로 묶거나, 묶인 사건을 푼다.
// 연결·풀기는 수색 기록과 제보를 지우지 않는다.
import { computed, ref } from 'vue'
import { linkIncident, unlinkIncident } from '@/api/admin'
import { useToastStore } from '@/stores/toast'
import { personLabel } from '@/utils/format'

const props = defineProps({ alerts: { type: Array, default: () => [] } })
const emit = defineEmits(['changed'])

const toast = useToastStore()
const safe182Id = ref(null)
const smsId = ref(null)
const busy = ref(false)

const single = (source) => props.alerts.filter((a) => a.source === source && a.incidentId == null)
const safe182Options = computed(() => single('SAFE182'))
const smsOptions = computed(() => single('DISASTER_SMS'))

const incidents = computed(() => {
  const groups = new Map()
  for (const a of props.alerts) {
    if (a.incidentId == null) continue
    if (!groups.has(a.incidentId)) groups.set(a.incidentId, [])
    groups.get(a.incidentId).push(a)
  }
  return [...groups.entries()].map(([incidentId, members]) => ({ incidentId, members }))
})

const label = (a) => `#${a.alertId} ${personLabel(a.missingPerson)} · ${a.regionName ?? '지역 미상'}`
const SOURCE_NAME = { DISASTER_SMS: '긴급재난문자', SAFE182: '안전Dream' }

async function run(task, okMessage) {
  if (busy.value) return
  busy.value = true
  try {
    await task()
    toast.show(okMessage, 'info')
    emit('changed')
  } catch (err) {
    toast.show(err?.message || '사건 연결을 바꾸지 못했습니다.', 'error')
  } finally {
    busy.value = false
  }
}

function link() {
  if (safe182Id.value == null || smsId.value == null) return
  run(async () => {
    await linkIncident([safe182Id.value, smsId.value])
    safe182Id.value = null
    smsId.value = null
  }, '같은 사건으로 연결했습니다.')
}

function unlink(incidentId) {
  run(() => unlinkIncident(incidentId), '사건 연결을 풀었습니다. 수색 기록은 그대로입니다.')
}
</script>

<template>
  <section class="incidents" aria-label="사건 연결">
    <form class="link-form" @submit.prevent="link">
      <label>
        <span>안전Dream 경보</span>
        <select v-model="safe182Id">
          <option :value="null" disabled>선택</option>
          <option v-for="a in safe182Options" :key="a.alertId" :value="a.alertId">{{ label(a) }}</option>
        </select>
      </label>
      <label>
        <span>긴급재난문자 경보</span>
        <select v-model="smsId">
          <option :value="null" disabled>선택</option>
          <option v-for="a in smsOptions" :key="a.alertId" :value="a.alertId">{{ label(a) }}</option>
        </select>
      </label>
      <button type="submit" class="btn primary" :disabled="busy || safe182Id == null || smsId == null">
        같은 사건으로 연결
      </button>
    </form>
    <p class="note">가린 이름·성별·나이·실종 날짜·시군구가 모두 같으면 자동으로 묶이고, 그 밖에는 여기서 확인해 묶습니다.</p>

    <p v-if="!incidents.length" class="empty">묶인 사건이 없습니다.</p>
    <article v-for="g in incidents" :key="g.incidentId" class="item">
      <header>
        <strong>사건 #{{ g.incidentId }}</strong>
        <button type="button" class="btn" :disabled="busy" @click="unlink(g.incidentId)">연결 풀기</button>
      </header>
      <ul>
        <li v-for="m in g.members" :key="m.alertId">{{ SOURCE_NAME[m.source] ?? m.source }} · {{ label(m) }}</li>
      </ul>
    </article>
  </section>
</template>

<style scoped>
.incidents {
  display: grid;
  gap: 8px;
}
.link-form {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
}
.link-form label {
  display: grid;
  gap: 4px;
  font-size: 12px;
  color: var(--mute);
}
select {
  min-height: var(--tap);
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font-size: 13px;
}
.item {
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
ul {
  margin: 6px 0 0;
  padding-left: 18px;
  font-size: 13px;
}
.btn {
  min-height: var(--tap);
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.btn.primary {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--on-fg);
}
.btn:disabled {
  opacity: 0.5;
  cursor: default;
}
.note,
.empty {
  margin: 0;
  font-size: 12px;
  color: var(--mute);
}
</style>
