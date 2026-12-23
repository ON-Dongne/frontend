// 알림 받을 동 찾기 (007 research.md 10장). 법정동과 읍, 면을 쓴다. 휴대폰 위치는 우리 서버로 보내지 않는다.
// 돌려주는 { code, name, short, lat, lng }의 좌표는 동의 가운데로, 지도에만 쓴다
import { loadKakaoMap } from './kakaoMap.js'

const round = (v) => Math.round(v * 1000) / 1000 // 약 100m

function toRegion({ code, first, second, third, x, y }) {
  // 앞 5자리가 시군구, 다음 3자리가 동(읍, 면), 끝 2자리가 리다. 리는 읍, 면으로 올린다
  if (!/^\d{5}(?!000)\d{5}$/.test(code ?? '')) return null
  const short = (third ?? '').split(' ')[0]
  if (!short) return null
  return {
    code: `${code.slice(0, 8)}00`,
    name: [first, second, short].filter(Boolean).join(' '),
    short,
    lat: Number(y),
    lng: Number(x),
  }
}

// 결과가 없으면 빈 목록, 카카오가 답하지 않으면 던진다
async function ask(call) {
  const { maps } = await loadKakaoMap()
  const { Geocoder, Status } = maps.services
  return new Promise((resolve, reject) => {
    call(new Geocoder(), (result, status) => {
      if (status === Status.OK) resolve(result)
      else if (status === Status.ZERO_RESULT) resolve([])
      else reject(new Error('카카오 주소 검색 실패'))
    })
  })
}

/** 좌표가 있는 동. 바다나 나라 밖이면 null */
export async function regionAt({ lat, lng }) {
  const found = await ask((g, done) => g.coord2RegionCode(round(lng), round(lat), done))
  const legal = found.find((r) => r.region_type === 'B')
  return (
    (legal &&
      toRegion({
        code: legal.code,
        first: legal.region_1depth_name,
        second: legal.region_2depth_name,
        third: legal.region_3depth_name,
        x: legal.x,
        y: legal.y,
      })) ||
    null
  )
}

/** 이름으로 찾은 동 목록. 같은 이름의 동이 여러 곳일 수 있다 */
export async function findRegions(query) {
  const text = query.trim()
  if (!text) return []
  const found = (await ask((g, done) => g.addressSearch(text, done))).filter(
    (r) => r.address_type === 'REGION',
  )
  const regions = await Promise.all(
    found.map(
      ({ address: a, x, y }) =>
        a?.b_code
          ? toRegion({
              code: a.b_code,
              first: a.region_1depth_name,
              second: a.region_2depth_name,
              third: a.region_3depth_name,
              x,
              y,
            })
          : regionAt({ lat: Number(y), lng: Number(x) }), // 역삼1동 같은 행정동은 그 자리의 법정동으로
    ),
  )
  const byCode = new Map()
  for (const r of regions) if (r && !byCode.has(r.code)) byCode.set(r.code, r)
  return [...byCode.values()]
}

/** "서울 강남구 역삼동"에서 "역삼동" */
export const shortRegion = (name) => name?.split(' ').at(-1) ?? ''
