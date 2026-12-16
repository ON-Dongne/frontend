<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useSearchStore } from '@/stores/search'

const route = useRoute()
const search = useSearchStore()

const tabs = computed(() => [
  { label: '홈', to: { name: 'home' } },
  { label: '수색', to: { name: 'zone-map', params: { id: search.alertId } } },
  { label: '제보', to: { name: 'report', params: { id: search.alertId } } },
  { label: '마이', to: { name: 'my' } },
])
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
  padding-bottom: 90px;
}
.tab {
  position: fixed;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  max-width: 480px;
  display: flex;
  justify-content: space-around;
  border-top: 1px solid var(--line);
  background: var(--card);
  padding: 8px 0 calc(14px + env(safe-area-inset-bottom));
  font-size: 12px;
}
.tab a {
  min-width: 56px;
  min-height: var(--tap);
  display: grid;
  place-items: center;
  color: var(--mute);
  text-decoration: none;
}
.tab a.router-link-exact-active {
  color: var(--ink);
  font-weight: 700;
}
</style>
