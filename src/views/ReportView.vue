<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { createReport } from '@/api/reports'
import { useGeolocation } from '@/composables/useGeolocation'
import { clockTime } from '@/utils/format'
import AppButton from '@/components/common/AppButton.vue'
import PageHeader from '@/components/common/PageHeader.vue'

const route = useRoute()
const router = useRouter()
const { coords, address, locate } = useGeolocation()

const seenAt = new Date()
const photoName = ref('')
const text = ref('')
const msg = ref('')
const error = ref(false)
const sending = ref(false)

onMounted(locate)

const onPhoto = (e) => (photoName.value = e.target.files[0]?.name ?? '')

async function send() {
  if (!text.value.trim()) {
    error.value = true
    msg.value = '본 내용을 한 줄이라도 적어주세요'
    return
  }
  sending.value = true
  try {
    await createReport(route.params.id, {
      ...coords.value,
      seenAt: seenAt.toISOString(),
      description: text.value,
      photoUrl: null,
    })
    error.value = false
    msg.value = '제보가 접수됐어요. 관리자와 경찰에 전달돼요.'
    text.value = ''
    photoName.value = ''
  } catch (err) {
    error.value = true
    msg.value = err?.message || '제보 전송에 실패했습니다. 다시 시도해 주세요.'
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <PageHeader title="제보하기" show-back @back="router.back()" />

  <label class="up">
    {{ photoName || '사진 추가 (선택)' }}
    <input type="file" accept="image/*" hidden @change="onPhoto" />
  </label>

  <div class="row">
    <span class="sub">위치</span><span>{{ address }} (자동)</span>
  </div>
  <div class="row">
    <span class="sub">시각</span><span>{{ clockTime(seenAt) }} (자동)</span>
  </div>

  <label for="desc" class="q">무엇을 봤나요?</label>
  <textarea
    id="desc"
    v-model="text"
    placeholder="예: 회색 점퍼 입은 할아버지가 버스정류장 쪽으로 걸어갔어요"
    @input="msg = ''"
  ></textarea>
  <p class="msg" :class="error ? 'err' : 'ok'" aria-live="polite">{{ msg }}</p>

  <AppButton variant="on" :disabled="sending" @click="send">제보 보내기</AppButton>
  <p class="sub mt">급한 상황이면 <a href="tel:112" class="call-link">112</a>에 바로 신고하세요.</p>
</template>

<style scoped>
.up {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: var(--tap);
  padding: 24px 16px;
  border: 1.5px dashed var(--line);
  border-radius: var(--radius);
  text-align: center;
  color: var(--mute);
  font-size: 14px;
  cursor: pointer;
}
.q {
  display: block;
  font-weight: 700;
  margin: 16px 0 6px;
}
textarea {
  width: 100%;
  min-height: 80px;
  padding: 10px;
  font-size: 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
}
textarea:focus {
  outline: 2px solid var(--on);
  outline-offset: 1px;
}
.msg {
  min-height: 20px;
  margin: 4px 0 0;
  font-size: 13px;
}
.err {
  color: var(--danger);
}
.ok {
  color: var(--ok);
}
.call-link {
  color: var(--danger);
  font-weight: 700;
}
</style>
