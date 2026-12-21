import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'ON동네',
        short_name: 'ON동네',
        lang: 'ko',
        start_url: '/',
        display: 'standalone',
        theme_color: '#ff5a1f',
        background_color: '#ffffff',
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // VITE_USE_MOCK=false로 실제 서버를 부를 때 /api를 로컬 Spring Boot로 넘긴다
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
})
