<script setup>
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
import RootLink from '@/components/common/RootLink.vue'

const router = useRouter()
const user = useUserStore()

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
          <span class="logo">ON동네 관제</span>
        </RouterLink>
        <nav class="nav" aria-label="관리자 메뉴">
          <RouterLink :to="{ name: 'admin' }">관제 현황</RouterLink>
          <RouterLink :to="{ name: 'admin-mock' }">모의 경보</RouterLink>
          <RouterLink :to="{ name: 'admin-tools' }">운영 도구</RouterLink>
        </nav>
      </div>
      <div class="head-right">
        <RootLink :to="{ name: 'home' }" class="util-link">시민 화면</RootLink>
        <button type="button" class="logout-btn" @click="handleLogout">로그아웃</button>
      </div>
    </header>
    <main class="admin-main"><RouterView /></main>
  </div>
</template>

<style scoped>
.admin {
  min-height: 100dvh;
  background: var(--bg);
}
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 20px;
  min-height: 64px;
  padding: 8px var(--admin-gutter);
  border-bottom: 1px solid var(--line);
  background: var(--card);
}
.head-left,
.head-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
}
.head-left {
  column-gap: 40px;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: var(--tap);
  color: var(--brand);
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
  font-size: 18px;
  font-weight: 800;
}
.nav {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.nav a,
.util-link,
.logout-btn {
  min-height: var(--tap);
  min-width: var(--tap);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 20px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--ink);
  font-size: 15px;
  font-weight: 700;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
}
.nav a.router-link-exact-active {
  background: var(--on);
  color: var(--on-fg);
}
.util-link,
.logout-btn {
  padding: 0 4px;
  color: var(--mute);
  font-size: 14px;
  font-weight: 400;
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
/* 메뉴 셋이 360px 한 줄에 들어가게 한다 */
@media (max-width: 600px) {
  .head-left {
    display: contents;
  }
  .nav {
    order: 1;
    width: 100%;
  }
  .nav a {
    padding: 0 10px;
    font-size: 14px;
  }
}
</style>
