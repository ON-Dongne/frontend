<script setup>
// 경보 하나가 어디까지 왔는지 보여 주는 네 단계. 지금 단계만 진하게 둔다
defineProps({
  // 1 발령, 2 이웃이 찾는 중, 3 제보, 4 해제하고 삭제
  stage: { type: Number, required: true },
})
const STAGES = ['발령', '이웃이 찾는 중', '제보', '해제하고 삭제']
</script>

<template>
  <ol class="stages" aria-label="진행 단계">
    <li
      v-for="(name, i) in STAGES"
      :key="name"
      :class="{ now: stage === i + 1, ahead: stage < i + 1 }"
      :aria-current="stage === i + 1 ? 'step' : undefined"
    >
      {{ i + 1 }}. {{ name }}
    </li>
  </ol>
</template>

<style scoped>
.stages {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  display: grid;
  place-items: center;
  min-height: 48px;
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--card);
  color: var(--on-ink);
  font-size: 16px;
  font-weight: 700;
  text-align: center;
}
.ahead {
  color: var(--mute);
}
.now {
  border-color: var(--on);
  background: var(--on);
  color: var(--on-fg);
}
@media (max-width: 700px) {
  .stages {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  li {
    min-height: 36px;
    font-size: 14px;
  }
}
</style>
