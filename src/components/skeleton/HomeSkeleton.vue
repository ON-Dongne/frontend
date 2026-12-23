<script setup>
import SkeletonBar from './SkeletonBar.vue'
</script>

<template>
  <div role="status">
    <h1 class="sr-only">실종경보</h1>
    <span class="sr-only">경보를 불러오는 중</span>
    <SkeletonBar class="title" :w="232" :h="24" />
    <SkeletonBar :w="150" :h="15" />
    <div class="card featured">
      <SkeletonBar :w="96" :h="120" :r="12" />
      <div class="body">
        <SkeletonBar :w="128" :h="19" />
        <SkeletonBar :w="180" :h="15" />
        <SkeletonBar class="gap" :w="84" :h="14" />
        <SkeletonBar :w="96" :h="16" />
        <SkeletonBar :w="82" :h="16" />
      </div>
      <SkeletonBar class="cta" :h="44" :r="14" />
    </div>
    <SkeletonBar class="mt" :h="180" :r="16" />
    <div class="others">
      <SkeletonBar :w="158" :h="17" />
      <SkeletonBar :w="56" :h="17" />
    </div>
  </div>
</template>

<style scoped>
.title {
  margin: 7px 0 10px;
}
.featured {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 12px;
  padding: 12px;
}
.body {
  display: grid;
  align-content: start;
  gap: 8px;
  padding-top: 2px;
}
.gap {
  margin-bottom: 8px;
}
.cta {
  grid-column: 1 / -1;
}
.others {
  display: flex;
  justify-content: space-between;
  margin-top: 8px;
  padding: 14px 0;
}
</style>
