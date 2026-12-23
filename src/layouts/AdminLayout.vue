<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
import RootLink from '@/components/common/RootLink.vue'

const router = useRouter()
const user = useUserStore()

const mockAlertRoute = computed(() =>
  router.hasRoute('admin-mock') ? { name: 'admin-mock' } : { name: 'admin-test-alert' },
)

async function handleLogout() {
  await user.logout()
  await router.replace({ name: 'home' })
}
</script>

<template>
  <div class="admin">
    <header class="head">
      <div class="head-left">
        <RouterLink :to="{ name: 'admin' }" class="brand">
          <img src="/favicon.png" width="24" height="24" alt="" class="brand-icon" />
          <span class="logo"><span class="on">ON</span>동네 관리자</span>
        </RouterLink>
        <nav class="nav" aria-label="관리자 메뉴">
          <RouterLink :to="{ name: 'admin' }">대시보드</RouterLink>
          <RouterLink :to="mockAlertRoute">모의 경보</RouterLink>
        </nav>
      </div>
      <div class="head-right">
        <RootLink :to="{ name: 'home' }" class="util-link">시민 화면</RootLink>
        <span class="nick">{{ user.me?.nickname || '관리자' }}</span>
        <button type="button" class="logout-btn" @click="handleLogout">로그아웃</button>
      </div>
    </header>
    <main class="admin-main"><RouterView /></main>
  </div>
</template>

<style scoped>
.admin {
  min-height: 100dvh;
  background: var(--card);
  max-width: 1200px;
  margin: 0 auto;
  padding: 14px 16px 24px;
}
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 20px;
  padding-bottom: 12px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--line);
}
.head-left,
.head-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: var(--tap);
  color: var(--ink);
  text-decoration: none;
  white-space: nowrap;
}
.brand-icon {
  display: block;
  width: 24px;
  height: 24px;
  border-radius: 6px;
}
.logo {
  font-size: 17px;
  font-weight: 800;
}
.on {
  color: var(--brand);
}
.nav {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.nav a,
.util-link,
.logout-btn {
  min-height: var(--tap);
  min-width: var(--tap);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: var(--mute);
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
}
.nav a.router-link-exact-active {
  border-color: var(--line);
  background: var(--bg);
  color: var(--ink);
  font-weight: 700;
}
.util-link,
.logout-btn {
  border-color: var(--line);
  background: var(--bg);
  color: var(--ink);
  font-size: 13px;
}
.nick {
  font-size: 13px;
  color: var(--mute);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.brand:focus-visible,
.nav a:focus-visible,
.util-link:focus-visible,
.logout-btn:focus-visible {
  outline: 2px solid var(--on);
  outline-offset: 2px;
}
.admin-main {
  min-width: 0;
}
</style>
