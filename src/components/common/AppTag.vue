<script setup>
// tone: on(경보) | ok(상태)
defineProps({ tone: { type: String, default: 'on' } })
</script>

<template>
  <span class="tag" :class="tone"><slot /></span>
</template>

<style scoped>
.tag {
  display: inline-block;
  font-size: 13px;
  padding: 2px 8px;
  border-radius: 99px;
  white-space: nowrap;
}
.on {
  background: var(--onbg);
  color: var(--on-ink);
}
.ok {
  background: var(--okbg);
  color: var(--ok);
}
</style>
