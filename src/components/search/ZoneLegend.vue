<template>
  <div class="lg">
    <span><i style="background: var(--card)"></i>0명</span>
    <span><i style="background: var(--go)"></i>1~2명</span>
    <span><i style="background: var(--ok)"></i>3명 이상</span>
    <span><i style="background: var(--on)"></i>실종 지점</span>
  </div>
</template>

<style scoped>
.lg {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 12px;
  color: var(--mute);
  margin: 8px 0;
}
.lg i {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 3px;
  border: 1px solid var(--line);
  margin-right: 4px;
  vertical-align: -1px;
}
</style>
