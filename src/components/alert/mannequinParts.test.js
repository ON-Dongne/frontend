// 파츠별 주 재질 표가 실제 모형 파일과 맞는지 본다 (006 research 20). GLB 압축과 무관한 JSON 머리만 읽는다.
// 새 패키지 없이 `node --test src/components/alert/mannequinParts.test.js`. mannequin/mobile 복사본이 있어야 한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PART_MATERIAL, SLOTS } from './mannequinParts.js'

const ROOT = fileURLToPath(new URL('../../../mannequin/mobile/', import.meta.url))
const AGES = ['infant', 'child', 'teen', 'adult', 'senior']

function materialsOf(age, key) {
  const buf = readFileSync(`${ROOT}${age}/${key}.glb`)
  const length = buf.readUInt32LE(12)
  const json = JSON.parse(buf.subarray(20, 20 + length).toString('utf8'))
  return (json.materials ?? []).map((m) => m.name).sort()
}

test('다섯 연령 모두 표의 파츠 파일이 있고 표 밖 파일이 없다', () => {
  const keys = Object.keys(PART_MATERIAL).sort()
  for (const age of AGES) {
    const files = readdirSync(`${ROOT}${age}`)
      .filter((f) => f.endsWith('.glb'))
      .map((f) => f.slice(0, -4))
      .sort()
    assert.deepEqual(files, keys, age)
  }
})

test('파츠마다 주 재질이 그 파일에 있다', () => {
  for (const age of AGES) {
    for (const [key, { material }] of Object.entries(PART_MATERIAL)) {
      if (material === null) continue
      assert.ok(materialsOf(age, key).includes(material), `${age}/${key}: ${material}`)
    }
  }
})

test('다섯 연령의 재질 구성이 같다', () => {
  for (const key of Object.keys(PART_MATERIAL)) {
    const adult = materialsOf('adult', key)
    for (const age of AGES) assert.deepEqual(materialsOf(age, key), adult, `${age}/${key}`)
  }
})

test('슬롯은 정해진 아홉 가지 중 하나다', () => {
  for (const { slot } of Object.values(PART_MATERIAL)) {
    assert.ok(slot === 'body' || SLOTS.includes(slot), slot)
  }
})
