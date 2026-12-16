import { ref, computed } from 'vue'
import { defineStore } from 'pinia'

// 지금 보고 있는 경보와 참여 중인 수색 세션
export const useSearchStore = defineStore('search', () => {
  const alertId = ref(1)
  const session = ref(null) // { sessionId, zoneId, zoneName, startedAt }

  const isSearching = computed(() => session.value !== null)

  const start = (s) => (session.value = s)
  const finish = () => (session.value = null)

  return { alertId, session, isSearching, start, finish }
})
