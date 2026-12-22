<script setup>
// S-02 경보 상세 (001 US2, FR-015~017). 로그인 없이 연다.
// 배치는 스토리보드 v2 S-02를 따른다: 사진·기본 정보 → 3D → 착의 칩 → 원문 → 출처 → 하단 버튼 자리
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getAlert } from '@/api/alerts'
import { useAlertFreshness } from '@/composables/useAlertFreshness'
import { useSearchStore } from '@/stores/search'
import { nameText, genderText, ageText, missingAtText, timeAgo } from '@/utils/format'
import AppTag from '@/components/common/AppTag.vue'
import AppButton from '@/components/common/AppButton.vue'
import TestBadge from '@/components/alert/TestBadge.vue'
import SourceBadge from '@/components/alert/SourceBadge.vue'
import Figure3D from '@/components/alert/Figure3D.vue'
import AppearanceChips from '@/components/alert/AppearanceChips.vue'
import SearchJoinAction from '@/components/search/SearchJoinAction.vue'

const PLACEHOLDER = '/images/person-placeholder.svg'

const route = useRoute()
const search = useSearchStore()
const { begin, isLatest, isEnded, markEnded } = useAlertFreshness()
const alert = ref(null)
const loading = ref(true)
const failed = ref(false)
const photoFailed = ref(false)

// 들어올 때마다 다시 요청하고, 응답이 오기 전에는 이전 경보를 지워 둔다 (US3)
async function load() {
  const id = route.params.id
  const seq = begin()
  alert.value = null
  loading.value = true
  failed.value = false
  photoFailed.value = false
  try {
    const data = await getAlert(id)
    if (!data) markEnded(id) // 늦게 온 404라도 종료된 사실은 남긴다
    if (!isLatest(seq) || isEnded(id)) return
    alert.value = data
    search.alertId = data.alertId
  } catch {
    if (isLatest(seq)) failed.value = true
  } finally {
    if (isLatest(seq)) loading.value = false
  }
}
watch(() => route.params.id, load, { immediate: true })

// 이전 요청의 늦은 404나 수색 참여 중 확인한 해제도 현재 표시 중인 경보에 반영한다.
watch(
  () => alert.value != null && isEnded(alert.value.alertId),
  (ended) => {
    if (ended) alert.value = null
  },
)

const person = computed(() => alert.value?.missingPerson)
const photo = computed(() =>
  person.value?.photoUrl && !photoFailed.value ? person.value.photoUrl : PLACEHOLDER,
)
const extractFailed = computed(() => alert.value?.appearance?.extractStatus === 'FAILED')
// 숨긴 수집 경보는 새 수색 참여를 받지 않는다. 이미 이 경보를 수색 중이면 이어하기는 그대로 둔다 (003 FR-018a)
const searchingThis = computed(
  () => search.isSearching && Number(search.session?.alertId) === Number(alert.value?.alertId),
)
const joinClosed = computed(() => alert.value?.joinable === false && !searchingThis.value)
const fromPolice = computed(() => alert.value?.sources?.includes('SAFE182'))
</script>

<template>
  <div class="bar">
    <RouterLink :to="{ name: 'home' }" class="back">← 뒤로</RouterLink>
    <h1 class="title">실종자 상세</h1>
    <span class="end">
      <AppTag v-if="alert">{{ timeAgo(alert.issuedAt) }} 발령</AppTag>
    </span>
  </div>

  <p v-if="loading" class="sub">불러오는 중…</p>
  <template v-else-if="failed">
    <p class="sub">경보를 불러오지 못했어요.</p>
    <AppButton variant="ghost" @click="load">다시 시도</AppButton>
  </template>
  <p v-else-if="!alert">종료되었거나 없는 경보입니다</p>

  <div v-else class="detail">
    <section class="profile">
      <img class="photo" :src="photo" alt="실종자 사진" @error="photoFailed = true" />
      <div>
        <h2 class="name">
          {{ nameText(person) }} ({{ genderText(person) }}, {{ ageText(person) }})
          <TestBadge v-if="alert.isTest" />
          <SourceBadge v-else :sources="alert.sources" />
        </h2>
        <p class="sub">실종 장소: {{ alert.lastSeenAddr || '미상' }}</p>
        <p class="sub">실종 일시: {{ missingAtText(person) }}</p>
      </div>
    </section>

    <Figure3D :appearance="alert.appearance" />
    <AppearanceChips :appearance="alert.appearance" />

    <!-- 원문은 접지 않는다. 추출이 실패하면 테두리로 강조한다 (FR-010) -->
    <section class="message" :class="{ strong: extractFailed }">
      <h3>경보 문자 원문</h3>
      <p>{{ alert.rawMessage }}</p>
    </section>

    <p class="source">
      출처: {{ alert.sourceLabel }}
      <span v-if="fromPolice" class="credit">자료 출처: 경찰청</span>
    </p>

    <!-- 002 수색 시작, 004 제보·112 버튼이 들어갈 자리 (FR-017) -->
    <div class="actions" data-slot="search-report-112">
      <p v-if="joinClosed" class="closed" role="status">현재 새 참여를 받지 않는 경보입니다</p>
      <SearchJoinAction
        v-else
        :alert-id="alert.alertId"
        :initial-alert="alert"
        @alert-released="markEnded"
      />
    </div>
  </div>
</template>

<style scoped>
.bar {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
}
.back {
  min-width: var(--tap);
  min-height: var(--tap);
  white-space: nowrap;
}
.title {
  margin: 0;
  font-size: 17px;
  text-align: center;
  overflow-wrap: anywhere;
}
.end {
  justify-self: end;
  max-width: 100%;
}
.detail {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
}
.profile {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
}
.photo {
  display: block;
  width: 88px;
  height: 104px;
  border-radius: var(--radius);
  object-fit: contain; /* 옷차림이 잘리지 않게 사진 전체를 보여 준다 */
  background: var(--bg);
}
.name {
  margin: 0 0 6px;
  font-size: 18px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.profile .sub {
  margin-top: 2px;
  overflow-wrap: anywhere;
}
.message {
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg);
  font-size: 14px;
}
.message.strong {
  border-color: var(--on);
}
.message h3 {
  margin: 0 0 4px;
  font-size: 13px;
}
.message p {
  margin: 0;
  line-height: 1.55;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
.source {
  margin: 0;
  color: var(--mute);
  font-size: 12px;
  text-align: center;
}
.credit {
  display: block;
  margin-top: 2px;
}
.closed {
  width: 100%;
  margin: 0;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  color: var(--mute);
  font-size: 14px;
  text-align: center;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
