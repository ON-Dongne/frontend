<template>
  <div class="admin">
    <header class="head">
      <b><span class="on">ON</span>동네 관리자</b>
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
  margin-bottom: 14px;
  font-size: 17px;
}
.on {
  color: var(--on);
}
</style>
