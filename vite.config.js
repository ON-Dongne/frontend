import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'

// 알림을 받는 코드. 내용이 바뀌면 주소도 바뀌어 브라우저가 예전 파일을 쓰지 않는다 (007 research.md 3장)
const pushSw = readFileSync(new URL('./public/push-sw.js', import.meta.url))
const pushSwUrl = `/push-sw.js?v=${createHash('sha256').update(pushSw).digest('hex').slice(0, 8)}`

export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
    VitePWA({
      // 새 버전은 src/composables/useAppUpdate.js가 등록하고, 수색·작성 중이 아닐 때 적용한다
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'ON동네',
        short_name: 'ON동네',
        lang: 'ko',
        start_url: '/',
        display: 'standalone',
        theme_color: '#1E3A8A',
        background_color: '#F6F8FB',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // 첫 방문 탭도 관리해야 수색 중 배포돼도 옛 화면 파일이 남아 제보 화면 등이 열린다
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/api\//, /^\/ws\//],
        runtimeCaching: [],
        importScripts: [pushSwUrl],
        globIgnores: ['**/node_modules/**/*', 'push-sw.js'],
      },
      includeAssets: ['splash-mascot.webp'],
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // VITE_USE_MOCK=false로 실제 서버를 부를 때 /api와 /ws를 로컬 Spring Boot로 넘긴다
    proxy: {
      '/api': 'http://localhost:8080',
      '/ws': {
        target: 'http://localhost:8080',
        ws: true,
      },
    },
  },
})
