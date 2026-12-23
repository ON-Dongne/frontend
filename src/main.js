import './styles/tokens.css'
import './styles/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { startAppUpdate } from './composables/useAppUpdate'

// 빨리 열리면 깜빡임처럼 보이므로 페이지를 연 뒤 이만큼은 둔다. 첫 화면은 그동안 뒤에서 불러온다
const SPLASH_MIN_MS = 900

function hideSplash() {
  const splash = document.getElementById('splash')
  setTimeout(
    () => {
      splash?.classList.add('done')
      setTimeout(() => splash?.remove(), 200)
    },
    Math.max(0, SPLASH_MIN_MS - performance.now()),
  )
}

const app = createApp(App)

app.use(createPinia())
app.use(router)
// 첫 화면으로 갈 준비가 되면(실패해도) 로딩 화면을 걷는다
router.isReady().then(hideSplash, hideSplash)

app.mount('#app')

startAppUpdate(router)
