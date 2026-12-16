import { ref, computed, onUnmounted } from 'vue'

// startedAt 부터 흐른 시간 (mm:ss)
export function useTimer(startedAt) {
  const now = ref(Date.now())
  const id = setInterval(() => (now.value = Date.now()), 1000)
  onUnmounted(() => clearInterval(id))

  const seconds = computed(() =>
    Math.max(0, Math.floor((now.value - new Date(startedAt).getTime()) / 1000)),
  )
  const label = computed(() => {
    const m = String(Math.floor(seconds.value / 60)).padStart(2, '0')
    const s = String(seconds.value % 60).padStart(2, '0')
    return `${m}:${s}`
  })

  return { seconds, label }
}
