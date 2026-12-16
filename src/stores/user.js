import { ref } from 'vue'
import { defineStore } from 'pinia'

export const useUserStore = defineStore('user', () => {
  const me = ref(null)
  const radiusKm = ref(2)

  const setMe = (user) => {
    me.value = user
    radiusKm.value = user.alertRadiusKm
  }

  return { me, radiusKm, setMe }
})
