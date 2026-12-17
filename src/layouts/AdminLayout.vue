<template>
  <div class="admin">
    <header class="head">
      <b class="logo"><span class="on">ON</span>동네 관리자</b>
      <nav class="nav">
        <RouterLink :to="{ name: 'admin' }">대시보드</RouterLink>
        <RouterLink :to="{ name: 'admin-test-alert' }">테스트 경보</RouterLink>
      </nav>
    </header>
    <main><RouterView /></main>
  </div>
</template>

<style scoped>
.admin {
  min-height: 100dvh;
  background: var(--card);
  max-width: 1200px;
  margin: 0 auto;
  padding: 18px 22px;
}
.head {
  display: flex;
  align-items: center;
  gap: 24px;
  margin-bottom: 14px;
}
.logo {
  font-size: 17px;
}
.on {
  color: var(--on);
}
.nav {
  display: flex;
  gap: 4px;
}
.nav a {
  min-height: 36px;
  display: inline-flex;
  align-items: center;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: 8px;
  color: var(--mute);
  font-size: 14px;
  text-decoration: none;
}
.nav a.router-link-exact-active {
  border-color: var(--line);
  background: var(--bg);
  color: var(--ink);
  font-weight: 700;
}
</style>
