import './styles/tokens.css'
import './styles/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { startAppUpdate } from './composables/useAppUpdate'

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')

startAppUpdate(router)
