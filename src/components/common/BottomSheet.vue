<template>
  <div class="sheet"><slot /></div>
</template>

<style scoped>
/* MobileLayout 하단 탭 위에 붙는다 */
.sheet {
  position: fixed;
  left: 50%;
  bottom: calc(var(--bottom-nav-height) + 10px + env(safe-area-inset-bottom, 0px));
  transform: translateX(-50%);
  width: 100%;
  max-width: 480px;
  background: var(--card);
  border-radius: 22px 22px 0 0;
  padding: 16px 18px 18px;
  box-shadow: var(--shadow-sheet);
}
</style>
