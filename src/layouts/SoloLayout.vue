<script setup>
import RootLink from '@/components/common/RootLink.vue'
</script>

<template>
  <div class="solo-shell">
    <header class="solo-bar">
      <RootLink :to="{ name: 'home' }" class="brand">
        <img src="/favicon.png" width="24" height="24" alt="" class="brand-icon" />
        <span class="brand-title"><span class="on">ON</span>동네</span>
      </RootLink>
    </header>
    <main class="solo-content">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.solo-shell {
  max-width: 480px;
  min-height: 100dvh;
  margin: 0 auto;
  background: var(--card);
  display: flex;
  flex-direction: column;
}
.solo-bar {
  display: flex;
  align-items: center;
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
  color: var(--ink);
  text-decoration: none;
}
.brand:focus-visible {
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
}
.on {
  color: var(--brand);
}
.solo-content {
  flex: 1;
  padding: 36px 18px 24px;
}
</style>
