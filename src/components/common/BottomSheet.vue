<template>
  <div class="sheet"><slot /></div>
</template>

<style scoped>
/* MobileLayout 하단 탭 위에 붙는다 */
.sheet {
  position: fixed;
  left: 50%;
  bottom: calc(66px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  width: 100%;
  max-width: 480px;
  background: var(--card);
  border-radius: 22px 22px 0 0;
  padding: 16px 18px 18px;
  box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.15);
}
</style>
