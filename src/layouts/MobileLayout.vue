<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { useSearchStore } from '@/stores/search'
import RootLink from '@/components/common/RootLink.vue'

const route = useRoute()
const user = useUserStore()
const search = useSearchStore()

// 비탭 상세 화면에서 상단 "수색 중" 바가 뜰 때 본문 위쪽 공간을 비워 제목과 사진이 가리지 않게 한다
const hasTopSearchBar = computed(
  () => search.isSearching && !route.meta.tab && !route.meta.hideSearchToast,
)

const tabs = [
  { label: '홈', to: { name: 'home' } },
  { label: '수색 현황', to: { name: 'status' } },
  { label: '마이', to: { name: 'my' } },
]
</script>

<template>
  <div class="mobile">
    <header v-if="route.meta.tab" class="app-bar">
      <RootLink :to="{ name: 'home' }" class="brand">
        <img src="/favicon.png" width="24" height="24" alt="" class="brand-icon" />
        <span class="brand-title"><span class="on">ON</span>동네</span>
      </RootLink>
      <div class="app-actions">
        <template v-if="user.isAuthenticated">
          <span class="nick">{{ user.me?.nickname || '이웃' }}</span>
          <RouterLink v-if="user.isAdmin" :to="{ name: 'admin' }" class="admin-link">
            관리자
          </RouterLink>
        </template>
        <button v-else type="button" class="auth-btn" @click="user.openLoginSheet()">
          로그인
        </button>
      </div>
    </header>
    <main class="content" :class="{ 'has-tab': route.meta.tab, 'has-top-search': hasTopSearchBar }">
      <RouterView />
    </main>
    <nav v-if="route.meta.tab" class="tab" aria-label="하단 메뉴">
      <RootLink v-for="t in tabs" :key="t.label" :to="t.to">{{ t.label }}</RootLink>
    </nav>
  </div>
</template>

<style scoped>
.mobile {
  max-width: 480px;
  min-height: 100dvh;
  margin: 0 auto;
  background: var(--card);
  position: relative;
}
.app-bar {
  position: sticky;
  top: 0;
  z-index: var(--z-appbar);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 56px;
  padding: 6px 18px;
  border-bottom: 1px solid var(--line);
  background: var(--card);
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: var(--tap);
  flex-shrink: 0;
  color: var(--ink);
  text-decoration: none;
}
.brand:focus-visible,
.auth-btn:focus-visible,
.admin-link:focus-visible,
.tab a:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
  border-radius: 8px;
}
.brand-icon {
  display: block;
  width: 24px;
  height: 24px;
  border-radius: 6px;
}
.brand-title {
  font-size: 17px;
  font-weight: 800;
  letter-spacing: -0.02em;
  white-space: nowrap;
}
.on {
  color: var(--brand);
}
.app-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.nick {
  font-size: 13px;
  font-weight: 600;
  color: var(--mute);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.auth-btn,
.admin-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--tap);
  min-width: var(--tap);
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--bg);
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
}
.content {
  padding: 18px 18px 24px;
}
.content.has-top-search {
  padding-top: calc(max(10px, env(safe-area-inset-top, 0px)) + 60px);
}
.content.has-tab {
  padding-bottom: calc(var(--bottom-nav-height) + 34px + env(safe-area-inset-bottom, 0px));
}
.tab {
  position: fixed;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  max-width: 480px;
  height: calc(var(--bottom-nav-height) + env(safe-area-inset-bottom, 0px));
  z-index: var(--z-tabbar);
  display: flex;
  justify-content: space-around;
  align-items: stretch;
  border-top: 1px solid var(--line);
  background: var(--card);
  padding: 0 8px env(safe-area-inset-bottom, 0px);
  font-size: 13px;
}
.tab a {
  position: relative;
  flex: 1;
  min-width: 64px;
  min-height: var(--tap);
  display: grid;
  place-items: center;
  color: var(--mute);
  text-decoration: none;
  white-space: nowrap;
}
.tab a.router-link-exact-active {
  color: var(--brand);
  font-weight: 700;
}
.tab a.router-link-exact-active::before {
  content: '';
  position: absolute;
  top: 0;
  left: 20%;
  right: 20%;
  height: 3px;
  border-radius: 0 0 3px 3px;
  background: var(--brand);
}
</style>
