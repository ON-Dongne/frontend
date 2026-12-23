// 우리 동네 알림 (007 contracts/frontend-push.md 3, 4장). 이 휴대폰에 하나뿐이라 모든 화면이 같은 상태를 쓴다
import { computed, reactive, readonly, ref } from 'vue'
import {
  getPushConfig,
  getPushStatus,
  putPushSubscription,
  setDemoDevice,
  turnOffPush,
} from '@/api/push'
import { getAlert } from '@/api/alerts'
import { createPushClient } from '@/utils/pushClient'
import { browserPushDevice, mockPushDevice } from '@/utils/pushDevice'
import { pushState } from '@/utils/pushState'
import { shortRegion } from '@/utils/region'

const device = import.meta.env.VITE_USE_MOCK !== 'false' ? mockPushDevice : browserPushDevice

// 저장소를 못 쓰는 브라우저에서도 화면은 그대로 열린다
const storage = {
  get(key) {
    try {
      return JSON.parse(localStorage.getItem(key))
    } catch {
      return null
    }
  },
  set(key, value) {
    try {
      if (value == null) localStorage.removeItem(key)
      else localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // 다음에 앱을 열면 꺼짐으로 보인다
    }
  },
}

const data = reactive({
  config: null,
  permission: device.permission(),
  saved: storage.get('ondongne.push'),
  justOn: false,
})
const env = device.env()
const state = computed(() => pushState({ ...env, ...data }))
const place = computed(() => {
  const s = data.saved
  return s ? { short: shortRegion(s.regionName), ...s } : null
})

const client = createPushClient({
  state: data,
  device,
  api: {
    getConfig: getPushConfig,
    save: putPushSubscription,
    status: getPushStatus,
    off: turnOffPush,
  },
  getAlert: (id) => getAlert(id, { suppressToast: true, silentAuth: true }),
  storage,
})

// 열려 있는 창: setup(동네 고르기), install(아이폰 추가 순서), blocked(다시 켜는 방법)
const sheet = ref(null)

/** 켜기, 바꾸기를 누르면 이 휴대폰에 맞는 창을 연다 */
function openSheet() {
  const kinds = { NEEDS_INSTALL: 'install', BLOCKED: 'blocked', ON: 'setup', OFF: 'setup' }
  client.refreshPermission()
  sheet.value = kinds[state.value] ?? null
}

/** 이 휴대폰으로 TEST 알림 받기 (관리자) */
async function setDemo(on) {
  const { endpoint } = data.saved
  const res = await setDemoDevice(endpoint, on)
  if (data.saved?.endpoint === endpoint) client.remember(endpoint, res) // 기다리는 사이에 껐으면 두지 않는다
}

export function usePushAlerts() {
  return {
    ...client,
    env,
    state,
    place,
    justOn: computed(() => data.justOn),
    clearJustOn: () => (data.justOn = false),
    sheet: readonly(sheet),
    openSheet,
    showSheet: (kind) => (sheet.value = kind),
    closeSheet: () => (sheet.value = null),
    setDemo,
  }
}
