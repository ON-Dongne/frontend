<script setup>
import AppSpinner from '@/components/common/AppSpinner.vue'
import SkeletonBar from './SkeletonBar.vue'
</script>

<template>
  <div class="detail" role="status">
    <span class="sr-only">경보를 불러오는 중</span>
    <div>
      <div class="figure">
        <div class="left">
          <SkeletonBar class="photo" />
          <SkeletonBar class="first" :w="64" />
          <SkeletonBar :w="78" />
          <SkeletonBar :w="52" />
        </div>
        <div class="center"><AppSpinner :size="32" label="모형을 불러오는 중이에요" /></div>
        <div class="labels">
          <div v-for="i in 3" :key="i">
            <SkeletonBar :w="34" :h="13" />
            <SkeletonBar class="name" :w="80" />
          </div>
        </div>
      </div>
      <div class="under">
        <SkeletonBar :w="130" :h="14" />
        <div class="views">
          <SkeletonBar v-for="i in 3" :key="i" :w="46" :h="44" :r="12" />
        </div>
      </div>
    </div>
    <div class="last-seen">
      <span class="term">마지막 목격</span>
      <div>
        <SkeletonBar :w="110" :h="18" />
        <SkeletonBar class="name" :w="130" :h="14" />
      </div>
    </div>
    <div class="message">
      <h2>경보 문자 원문</h2>
      <SkeletonBar :h="14" />
      <SkeletonBar w="94%" :h="14" />
      <SkeletonBar w="65%" :h="14" />
    </div>
    <div class="actions">
      <SkeletonBar :w="104" :h="52" :r="14" />
      <SkeletonBar class="join" :h="52" :r="14" />
    </div>
  </div>
</template>

<style scoped>
.detail {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
}
/* 실제 모형 무대(Figure3D)와 같이 이 영역만 밝은 색을 쓴다 */
.figure {
  position: relative;
  display: flex;
  justify-content: space-between;
  min-height: 346px;
  padding: 12px;
  border-radius: var(--radius-lg);
  color-scheme: light;
  background: var(--line);
  --skeleton: var(--card);
}
.left {
  display: grid;
  align-content: start;
  gap: 13px;
  width: 30%;
}
.photo {
  height: auto !important;
  aspect-ratio: 3 / 4;
}
.first {
  margin-top: 25px;
}
.center {
  position: absolute;
  top: calc(50% - 16px);
  left: calc(50% - 16px);
}
.labels {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  width: 29%;
  padding: 64px 0 4px;
}
.name {
  margin-top: 7px;
}
.under {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
}
.views {
  display: flex;
  gap: 4px;
}
.last-seen {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 12px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}
.term {
  color: var(--mute);
  font-size: 13px;
}
.message {
  display: grid;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--bg);
}
.message h2 {
  margin: 0;
  font-size: 15px;
}
.actions {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: var(--z-tabbar);
  display: flex;
  gap: 8px;
  max-width: 480px;
  margin: 0 auto;
  padding: 10px 18px calc(10px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--line);
  background: var(--card);
}
.join {
  flex: 1;
}
</style>
