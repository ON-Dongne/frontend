import { ref } from 'vue'
import { defineStore } from 'pinia'

export const useToastStore = defineStore('toast', () => {
  const message = ref('')
  const tone = ref('error')
  const visible = ref(false)
  let timerId = null

  function dismiss() {
    if (timerId !== null) {
      clearTimeout(timerId)
      timerId = null
    }
    visible.value = false
    message.value = ''
  }

  function show(nextMessage, nextTone = 'error', durationMs = 3500) {
    if (!nextMessage) return
    dismiss()
    message.value = nextMessage
    tone.value = nextTone
    visible.value = true
    if (durationMs > 0) {
      timerId = setTimeout(() => {
        dismiss()
      }, durationMs)
    }
  }

  function reset() {
    dismiss()
    tone.value = 'error'
  }

  return { message, tone, visible, show, dismiss, reset }
})
