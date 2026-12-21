<script setup>
import { useRoute } from 'vue-router'

const route = useRoute()

const tabs = [
  { label: '홈', to: { name: 'home' } },
  { label: '수색 현황', to: { name: 'status' } },
  { label: '마이', to: { name: 'my' } },
]
</script>

<template>
  <div class="mobile">
    <main class="content" :class="{ 'has-tab': route.meta.tab }">
      <RouterView />
    </main>
    <nav v-if="route.meta.tab" class="tab" aria-label="하단 메뉴">
      <RouterLink v-for="t in tabs" :key="t.label" :to="t.to">{{ t.label }}</RouterLink>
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
.content {
  padding: 22px 18px 24px;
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
  padding: 6px 0 env(safe-area-inset-bottom, 0px);
  font-size: 13px;
}
.tab a {
  min-width: 64px;
  min-height: var(--tap);
  display: grid;
  place-items: center;
  color: var(--mute);
  text-decoration: none;
}
.tab a.router-link-exact-active {
  color: var(--brand);
  font-weight: 700;
}
</style>
