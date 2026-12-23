<script setup>
// 탭 화면으로 가는 링크. 위에 쌓인 화면을 걷어 내 뒤로 가도 예전 화면이 다시 나오지 않는다
import { RouterLink, useRouter } from 'vue-router'
import { goRoot } from '@/utils/navigation'

defineOptions({ inheritAttrs: false })
const props = defineProps({ to: { type: Object, required: true } })
const router = useRouter()

function onClick(e) {
  // 새 탭으로 열기는 브라우저에 맡긴다
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  goRoot(router, props.to)
}
</script>

<template>
  <RouterLink v-slot="{ href, isExactActive }" :to="to" custom>
    <a
      v-bind="$attrs"
      :href="href"
      :class="{ 'router-link-exact-active': isExactActive }"
      :aria-current="isExactActive ? 'page' : undefined"
      @click="onClick"
    >
      <slot />
    </a>
  </RouterLink>
</template>
