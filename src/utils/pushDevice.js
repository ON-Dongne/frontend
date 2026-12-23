// 브라우저의 알림 기능. 화면 자료를 목으로 볼 때는 mockPushDevice를 쓴다
const READY_TIMEOUT_MS = 10000

const toBytes = (key) =>
  Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const toText = (buffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

// 아이패드는 맥으로 보이지만 손가락을 쓴다
const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isStandalone = () =>
  navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches

async function ready() {
  let timer
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('서비스 워커가 준비되지 않음')), READY_TIMEOUT_MS)
  })
  try {
    return await Promise.race([navigator.serviceWorker.ready, late])
  } finally {
    clearTimeout(timer)
  }
}
const registration = async () => (await navigator.serviceWorker?.getRegistration()) ?? null

export const browserPushDevice = {
  // 서비스 워커는 빌드한 화면에만 있다
  env: () => ({
    supported:
      import.meta.env.PROD &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window,
    ios: isIos(),
    standalone: isStandalone(),
  }),
  permission: () => window.Notification?.permission ?? 'default',
  requestPermission: () => window.Notification.requestPermission(),
  subscription: async () => (await registration())?.pushManager?.getSubscription() ?? null,
  subscribe: async (key) =>
    (await ready()).pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: toBytes(key),
    }),
  keyOf: (sub) => {
    const key = sub.options?.applicationServerKey
    return key ? toText(key) : null
  },
  notifications: async () =>
    ((await (await registration())?.getNotifications?.()) ?? []).filter(
      (n) => n.data?.app === 'ondongne',
    ),
}

// 권한 창과 전달 서비스 없이 화면을 본다. localStorage의 ondongne.push.mockPhone에
// granted, denied, unsupported, ios를 적으면 그 휴대폰처럼 보인다
const PHONE = 'ondongne.push.mockPhone'
const ENDPOINT = 'https://push.example.test/mock-phone'
const phone = () => localStorage.getItem(PHONE) ?? 'default'
const mockSubscription = {
  endpoint: ENDPOINT,
  toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'mock', auth: 'mock' } }),
  unsubscribe: async () => true,
}
export const mockPushDevice = {
  env: () => ({ supported: phone() !== 'unsupported', ios: phone() === 'ios', standalone: false }),
  permission: () => (['granted', 'denied'].includes(phone()) ? phone() : 'default'),
  requestPermission: async () => {
    if (phone() !== 'denied') localStorage.setItem(PHONE, 'granted')
    return phone()
  },
  subscription: async () => (phone() === 'granted' ? mockSubscription : null),
  subscribe: async () => mockSubscription,
  keyOf: () => 'mock-public-key',
  notifications: async () => [],
}
