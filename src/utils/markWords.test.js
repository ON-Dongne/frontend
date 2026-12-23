import test from 'node:test'
import assert from 'node:assert/strict'
import { excerptOf, markWords } from './markWords.js'

const RAW =
  '김○○ 씨를 찾습니다. 170cm, 마른 체형, 검정 반소매, 남색 반바지, 흰머리. 112로 신고 바랍니다.'

test('찾은 말에만 표시를 달고 글자는 바꾸지 않는다', () => {
  const parts = markWords(RAW, ['검정 반소매', '남색 반바지', null])
  assert.equal(parts.map((p) => p.text).join(''), RAW)
  assert.deepEqual(
    parts.filter((p) => p.mark).map((p) => p.text),
    ['검정 반소매', '남색 반바지'],
  )
})

test('찾은 말이 모인 곳만 잘라 오고 앞뒤를 줄임표로 알린다', () => {
  const cut = excerptOf(RAW, ['검정 반소매', '남색 반바지'])
  assert.match(cut, /^… .*검정 반소매, 남색 반바지.* …$/)
  assert.ok(cut.length < RAW.length)
})

test('글에 없는 말만 있으면 빈 글을 준다', () => {
  assert.equal(excerptOf(RAW, ['빨간 모자', null]), '')
  assert.equal(excerptOf(null, ['검정 반소매']), '')
})
