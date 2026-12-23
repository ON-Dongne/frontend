<script setup>
import SkeletonBar from './SkeletonBar.vue'
</script>

<template>
  <div role="status">
    <span class="sr-only">수색 기록을 불러오는 중</span>
    <div class="promise">
      <h1>경보가 해제되면 지나온 길을 지워요</h1>
      <SkeletonBar :w="206" :h="16" />
    </div>
    <div class="stats">
      <div v-for="name in ['수색', '걸은 거리']" :key="name">
        <span>{{ name }}</span>
        <SkeletonBar :w="64" :h="22" />
      </div>
    </div>
    <h2>수색 기록</h2>
    <div v-for="i in 3" :key="i" class="card">
      <div class="head">
        <SkeletonBar :w="114" :h="18" />
        <SkeletonBar :w="53" :h="22" :r="11" />
      </div>
      <SkeletonBar :w="100" :h="15" />
      <SkeletonBar class="when" :w="190" :h="13" />
    </div>
  </div>
</template>

<style scoped>
.promise {
  padding: 16px;
  border-radius: var(--radius-lg);
  background: var(--okbg);
}
.promise h1 {
  margin: 0 0 12px;
  font-size: 16px;
}
.stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 14px;
  padding: 14px 16px;
  border-radius: var(--radius-lg);
  background: var(--bg);
}
.stats div {
  display: grid;
  gap: 6px;
}
.stats span {
  color: var(--mute);
  font-size: 13px;
}
h2 {
  margin: 20px 0 8px;
  font-size: 16px;
}
.head {
  display: flex;
  justify-content: space-between;
  margin-bottom: 9px;
}
.when {
  margin-top: 10px;
}
</style>
