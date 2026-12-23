import test from 'node:test'
import assert from 'node:assert/strict'
import { findRegions, regionAt, shortRegion } from './region.js'

const asked = []
let coordResult = []
let addressResult = []
let status = 'OK'

class Geocoder {
  coord2RegionCode(lng, lat, done) {
    asked.push([lng, lat])
    done(coordResult, coordResult.length ? status : 'ZERO_RESULT')
  }
  addressSearch(query, done) {
    asked.push(query)
    done(addressResult, addressResult.length || status === 'ERROR' ? status : 'ZERO_RESULT')
  }
}
const Status = { OK: 'OK', ZERO_RESULT: 'ZERO_RESULT', ERROR: 'ERROR' }
globalThis.window = { kakao: { maps: { load: (f) => f(), services: { Geocoder, Status } } } }

test.beforeEach(() => {
  asked.length = 0
  coordResult = []
  addressResult = []
  status = 'OK'
})

const byCoord = (type, code, third, extra = {}) => ({
  region_type: type,
  code,
  region_1depth_name: '서울특별시',
  region_2depth_name: '강남구',
  region_3depth_name: third,
  region_4depth_name: '',
  x: 127.03,
  y: 37.49,
  ...extra,
})
const byName = (b_code, third, extra = {}) => ({
  address_type: 'REGION',
  x: '127.0363',
  y: '37.4999',
  address: {
    b_code,
    region_1depth_name: '서울',
    region_2depth_name: '강남구',
    region_3depth_name: third,
  },
  ...extra,
})

test('좌표를 소수 셋째 자리로 줄여 묻고 법정동을 고른다', async () => {
  coordResult = [byCoord('H', '1168064000', '역삼1동'), byCoord('B', '1168010100', '역삼동')]
  const region = await regionAt({ lat: 37.500612, lng: 127.036449 })
  assert.deepEqual(asked, [[127.036, 37.501]])
  assert.equal(region.code, '1168010100')
  assert.equal(region.name, '서울특별시 강남구 역삼동')
  assert.equal(region.short, '역삼동')
})

test('리는 읍과 면으로 올린다', async () => {
  coordResult = [
    byCoord('B', '2671025021', '기장읍', {
      region_1depth_name: '부산광역시',
      region_2depth_name: '기장군',
      region_4depth_name: '대라리',
    }),
  ]
  const region = await regionAt({ lat: 35.24, lng: 129.21 })
  assert.equal(region.code, '2671025000')
  assert.equal(region.name, '부산광역시 기장군 기장읍')

  addressResult = [byName('2671025021', '기장읍 대라리')]
  assert.equal((await findRegions('대라리'))[0].short, '기장읍')
})

test('행정동은 그 자리의 법정동으로 바꾸고 같은 곳은 하나로 합친다', async () => {
  coordResult = [byCoord('B', '1168010100', '역삼동')]
  addressResult = [byName('1168010100', '역삼동'), byName('', '역삼1동'), byName('', '역삼2동')]
  const found = await findRegions(' 역삼 ')
  assert.equal(asked[0], '역삼')
  assert.deepEqual(
    found.map((r) => r.name),
    ['서울 강남구 역삼동'],
  )
})

test('시군구와 도로명, 건물은 뺀다', async () => {
  addressResult = [
    byName('1168000000', ''),
    byName('1168010100', '역삼동', { address_type: 'ROAD_ADDR' }),
  ]
  assert.deepEqual(await findRegions('강남구'), [])
})

test('없는 이름은 빈 목록이고, 카카오가 답하지 않으면 던진다', async () => {
  assert.deepEqual(await findRegions('없는동'), [])
  assert.deepEqual(await findRegions('  '), [])
  assert.equal(await regionAt({ lat: 0, lng: 0 }), null)
  status = 'ERROR'
  await assert.rejects(findRegions('역삼동'))
})

test('화면에는 마지막 이름만 쓴다', () => {
  assert.equal(shortRegion('서울 강남구 역삼동'), '역삼동')
  assert.equal(shortRegion(undefined), '')
})
