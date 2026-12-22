<script setup>
// 확인 필요 탭 (003 FR-018b). 숨긴 경보를 이유별로 "목록에서 사라짐 · 확인 필요", "기한 만료 · 확인 필요"로 보여 주고
// 관리자가 공식 해제 여부를 판단하게 한다. 해제는 005 ReleaseButton이 맡는다.
import ReleaseButton from './ReleaseButton.vue'
import { personLabel, timeAgo } from '@/utils/format'

defineProps({
  alerts: { type: Array, default: () => [] },
  // 묶인 경보 수를 세는 관제 경보 목록 전부
  allAlerts: { type: Array, default: () => [] },
})
const emit = defineEmits(['select-alert', 'released'])

const SOURCE_NAME = { DISASTER_SMS: '긴급재난문자', SAFE182: '안전Dream', TEST: 'TEST' }
const when = (iso) => (iso ? timeAgo(iso) : '없음')
</script>

<template>
  <section class="hidden-list" aria-label="확인 필요 경보">
    <p v-if="!alerts.length" class="empty">확인이 필요한 숨긴 경보가 없습니다.</p>
    <article v-for="a in alerts" :key="a.alertId" class="item">
      <header>
        <button type="button" class="link" @click="emit('select-alert', a.alertId)">
          #{{ a.alertId }} {{ personLabel(a.missingPerson) }}
        </button>
        <span class="tag" :class="a.visibility === 'HIDDEN_EXPIRED' ? 'expired' : 'missing'">
          {{ a.statusLabel }}
        </span>
      </header>
      <p class="meta">
        {{ SOURCE_NAME[a.source] ?? a.source }} · 연속 누락 {{ a.missCount }}회 · 출처에서 마지막 확인
        {{ when(a.lastSeenInSourceAt) }}
        <template v-if="a.expiresAt"> · 표시 기한 {{ new Date(a.expiresAt).toLocaleString('ko-KR') }}</template>
      </p>
      <p class="note">새 수색 참여만 막혔고, 진행 중 수색·제보는 계속됩니다.</p>
      <ReleaseButton :alert="a" :alerts="allAlerts" @released="emit('released', $event)" />
    </article>
  </section>
</template>

<style scoped>
.hidden-list {
  display: grid;
  gap: 8px;
}
.item {
  display: grid;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
}
header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}
.link {
  min-height: var(--tap);
  padding: 0;
  border: 0;
  background: none;
  color: var(--on-ink);
  font-size: 14px;
  font-weight: 700;
  text-align: left;
  cursor: pointer;
}
.tag {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}
.tag.missing {
  background: var(--gobg);
  color: var(--go);
}
.tag.expired {
  background: var(--bg);
  color: var(--mute);
  border: 1px solid var(--line);
}
.meta,
.note,
.empty {
  margin: 0;
  font-size: 12px;
  color: var(--mute);
}
</style>
