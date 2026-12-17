<script setup>
import { ref, onMounted } from 'vue'
import { getAdminSummary, getAdminReports, updateReportStatus } from '@/api/admin'
import { clockTime, timeAgo } from '@/utils/format'

const summary = ref(null)
const reports = ref([])

const STATUS = { NEW: '확인 중', FORWARDED: '경찰 전달', HIDDEN: '숨김' }

onMounted(async () => {
  ;[summary.value, reports.value] = await Promise.all([getAdminSummary(), getAdminReports()])
})

const changeStatus = (r, status) => {
  r.status = status
  updateReportStatus(r.reportId, status)
}
</script>

<template>
  <div class="top">
    <p v-if="summary" class="sub">
      스케줄러 {{ summary.schedulerOk ? '정상' : '오류' }} ·
      {{ timeAgo(summary.lastCollectedAt) }} 수집
    </p>
    <RouterLink :to="{ name: 'admin-test-alert' }" class="new">+ 테스트 경보 보내기</RouterLink>
  </div>

  <div v-if="summary" class="kpi">
    <div>
      <b>{{ summary.activeAlerts }}</b><span>진행 중 경보</span>
    </div>
    <div>
      <b>{{ summary.searchers }}</b><span>수색 참여자</span>
    </div>
    <div>
      <b>{{ summary.visitedZones }}/{{ summary.totalZones }}</b
      ><span>사람이 간 구역</span>
    </div>
    <div>
      <b>{{ summary.newReports }}</b><span>새 제보</span>
    </div>
  </div>

  <div class="scroll">
    <table class="tbl">
      <thead>
        <tr>
          <th>시각</th>
          <th>경보</th>
          <th>제보 내용</th>
          <th>처리</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in reports" :key="r.reportId" :class="{ hidden: r.status === 'HIDDEN' }">
          <td>{{ clockTime(r.seenAt) }}</td>
          <td>{{ r.alertName }}</td>
          <td>{{ r.description }}<span v-if="r.photoUrl" class="sub"> (사진)</span></td>
          <td>
            <select
              :value="r.status"
              :aria-label="`${r.reportId}번 제보 처리`"
              @change="changeStatus(r, $event.target.value)"
            >
              <option v-for="(label, key) in STATUS" :key="key" :value="key">{{ label }}</option>
            </select>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.new {
  min-height: 36px;
  display: inline-flex;
  align-items: center;
  padding: 0 14px;
  border-radius: 8px;
  background: var(--on);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
}
.kpi {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin: 10px 0;
}
.kpi div {
  background: var(--bg);
  border-radius: 10px;
  padding: 10px;
}
.kpi b {
  display: block;
  font-size: 22px;
}
.kpi span {
  font-size: 12px;
  color: var(--mute);
}
@media (max-width: 600px) {
  .kpi {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.scroll {
  overflow-x: auto;
}
.tbl {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.tbl th,
.tbl td {
  padding: 7px 6px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
}
.tbl td:nth-child(3) {
  white-space: normal;
}
.hidden td {
  opacity: 0.5;
}
select {
  min-height: 36px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  padding: 0 6px;
}
</style>
