<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getAlert } from '@/api/alerts'
import { useSearchStore } from '@/stores/search'
import { personLabel, timeAgo, TARGET_TYPE } from '@/utils/format'
import AppTag from '@/components/common/AppTag.vue'
import AppButton from '@/components/common/AppButton.vue'
import Figure3DPlaceholder from '@/components/alert/Figure3DPlaceholder.vue'
import AppearanceChips from '@/components/alert/AppearanceChips.vue'

const route = useRoute()
const router = useRouter()
const search = useSearchStore()
const alert = ref(null)
const loading = ref(true)

onMounted(async () => {
  alert.value = await getAlert(route.params.id)
  loading.value = false
  if (alert.value) search.alertId = alert.value.alertId
})

const join = () => router.push({ name: 'zone-map', params: { id: route.params.id } })
</script>

<template>
  <div class="bar">
    <RouterLink :to="{ name: 'home' }" class="back">← 뒤로</RouterLink>
    <AppTag v-if="alert?.status === 'ACTIVE'">{{ timeAgo(alert.issuedAt) }} 발생</AppTag>
  </div>

  <p v-if="loading" class="sub">불러오는 중…</p>
  <p v-else-if="!alert" class="sub">경보를 찾을 수 없어요</p>
  <template v-else-if="alert.status !== 'ACTIVE'">
    <h1 class="ttl">해제된 경보예요</h1>
    <p class="sub">{{ alert.lastSeenAddr }} · 실종자 정보는 삭제됐어요</p>
  </template>

  <template v-else>
    <h1 class="ttl">{{ personLabel(alert.missingPerson) }}</h1>
    <p class="sub">{{ alert.lastSeenAddr }} · {{ TARGET_TYPE[alert.missingPerson.targetType] }}</p>

    <Figure3DPlaceholder class="mt" :appearance="alert.appearance" />
    <AppearanceChips :appearance="alert.appearance" />

    <details>
      <summary class="sub">경보 원문 (LLM 분석 전)</summary>
      <p class="raw">{{ alert.rawMessage }}</p>
    </details>

    <AppButton variant="on" @click="join">수색 참여하기</AppButton>
  </template>
</template>

<style scoped>
summary {
  cursor: pointer;
  min-height: var(--tap);
  display: flex;
  align-items: center;
}
</style>
