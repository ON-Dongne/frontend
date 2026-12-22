// 001 contracts/alerts.md 목록·상세 모양에 003 contracts/alerts-delta.md 필드(sources, coordPrecision, joinable)를 더했다.
// 인물은 모두 가상이다. 서버처럼 해제(RELEASED) 경보는 목록에서 빼고 상세는 null(404)을 준다.
// visibility는 서버 내부 값이라 응답에 넣지 않는다. 없으면 PUBLIC으로 본다(모의 발령은 늘 PUBLIC).
// 목록은 PUBLIC만, 상세는 PENDING_REVIEW를 뺀 경보만 준다. 격자 필드와 searcherCount는 없다.
import { minutesAgo } from './time'

// 상세 모양에 status만 더한 원본. 목록 항목은 여기서 만든다.
export const alerts = [
  {
    alertId: 1,
    source: 'TEST',
    isTest: true,
    sourceLabel: 'TEST · 모의 발령',
    status: 'ACTIVE',
    regionName: '서울특별시 강남구 역삼동',
    lastSeenAddr: '역삼공원 정문',
    lastSeenLat: 37.5006,
    lastSeenLng: 127.0364,
    rawMessage:
      '[실종경보] 역삼공원 정문 인근에서 배회 중 실종된 김○○ 씨(남, 78세)를 찾습니다. 170cm, 마른 체형, 검정 반소매, 남색 반바지, 흰머리. 보신 분은 112로 신고 바랍니다.',
    issuedAt: minutesAgo(32),
    missingPerson: {
      nameMasked: '김○○',
      gender: 'M',
      age: 78,
      missingAt: minutesAgo(122),
      photoUrl: null,
    },
    appearance: {
      extractStatus: 'SUCCESS',
      heightCm: 170,
      bodyType: { text: '마른', level: 'THIN' },
      top: { text: '검정 반소매', colorKey: 'black' },
      bottom: { text: '남색 반바지', colorKey: 'navy' },
      shoes: null,
      features: '흰머리',
    },
  },
  {
    // R2 반경 확인용: 시드 지점에서 약 3.7km
    alertId: 3,
    source: 'TEST',
    isTest: true,
    sourceLabel: 'TEST · 모의 발령',
    status: 'ACTIVE',
    regionName: '서울특별시 강남구 신사동',
    lastSeenAddr: '신사역 8번 출구',
    lastSeenLat: 37.5326,
    lastSeenLng: 127.0246,
    rawMessage:
      '[실종경보] 신사역 8번 출구 부근에서 실종된 박○○ 양(여, 9세)을 찾습니다. 130cm, 노란 후드티, 청바지, 분홍 운동화.',
    issuedAt: minutesAgo(8),
    missingPerson: {
      nameMasked: '박○○',
      gender: 'F',
      age: 9,
      missingAt: minutesAgo(40),
      photoUrl: null,
    },
    appearance: {
      extractStatus: 'PENDING',
      heightCm: null,
      bodyType: null,
      top: null,
      bottom: null,
      shoes: null,
      features: null,
    },
  },
  {
    // 003 수집 경보 예시: 안전Dream, 장소를 못 찾아 발송 지역 좌표(REGION)를 썼다
    alertId: 4,
    source: 'SAFE182',
    isTest: false,
    sourceLabel: '안전Dream',
    visibility: 'PUBLIC',
    coordPrecision: 'REGION',
    status: 'ACTIVE',
    regionName: '서울특별시 강남구',
    lastSeenAddr: '대모산 입구 부근',
    lastSeenLat: 37.5172,
    lastSeenLng: 127.0473,
    rawMessage:
      '[안전Dream] 이○○ 씨(남, 81세)를 찾습니다. 160cm, 보통 체형, 회색 점퍼, 검정 바지, 흰색 운동화.',
    issuedAt: minutesAgo(15),
    missingPerson: {
      nameMasked: '이○○',
      gender: 'M',
      age: 81,
      missingAt: null,
      photoUrl: null,
    },
    appearance: {
      extractStatus: 'SUCCESS',
      heightCm: 160,
      bodyType: { text: '보통', level: 'AVERAGE' },
      top: { text: '회색 점퍼', colorKey: 'gray' },
      bottom: { text: '검정 바지', colorKey: 'black' },
      shoes: { text: '흰색 운동화', colorKey: 'white' },
      features: null,
    },
  },
  {
    // 검증 전 수집 경보: 시민 목록·상세 어디에도 나오지 않는다(FR-005a)
    alertId: 5,
    source: 'DISASTER_SMS',
    isTest: false,
    sourceLabel: '긴급재난문자',
    visibility: 'PENDING_REVIEW',
    coordPrecision: 'NONE',
    status: 'ACTIVE',
    regionName: '서울특별시 가상구',
    lastSeenAddr: null,
    lastSeenLat: null,
    lastSeenLng: null,
    rawMessage: '[가상경찰서] 배회 중인 가○○씨(남, 79세)를 찾습니다.',
    issuedAt: minutesAgo(3),
    missingPerson: null,
    appearance: null,
  },
  {
    // 안전Dream 목록에서 2회 연속 빠진 경보: 시민 목록에서 숨지만 상세는 보이고 새 참여만 막힌다(FR-018a)
    alertId: 6,
    source: 'SAFE182',
    isTest: false,
    sourceLabel: '안전Dream',
    visibility: 'HIDDEN_MISSING',
    missCount: 2,
    coordPrecision: 'EXACT',
    status: 'ACTIVE',
    regionName: '서울특별시 가상구',
    lastSeenAddr: '가상공원 정문',
    lastSeenLat: 37.4955,
    lastSeenLng: 127.0301,
    rawMessage: '[안전Dream] 나○○(여, 8세), 가상공원 정문에서 실종. 착의: 분홍 점퍼.',
    issuedAt: minutesAgo(60 * 30),
    missingPerson: { nameMasked: '나○○', gender: 'F', age: 8, missingAt: null, photoUrl: null },
    appearance: {
      extractStatus: 'SUCCESS',
      heightCm: null,
      bodyType: null,
      top: { text: '분홍 점퍼', colorKey: 'pink' },
      bottom: null,
      shoes: null,
      features: null,
    },
  },
  {
    alertId: 2,
    source: 'TEST',
    isTest: true,
    sourceLabel: 'TEST · 모의 발령',
    status: 'RELEASED',
    regionName: '서울특별시 강남구 역삼동',
    lastSeenAddr: '역삼역 3번 출구',
    lastSeenLat: 37.5007,
    lastSeenLng: 127.0365,
    rawMessage: '[실종경보] 시험용 경보입니다. 해제되어 실종자 정보는 파기되었습니다.',
    issuedAt: minutesAgo(60 * 26),
    missingPerson: null,
    appearance: null,
  },
]

const RADIUS_OPTIONS = [1, 2, 3, 5]
const MAX_TAGS = 4

// 서버 GeoDistance와 같은 하버사인 직선거리(km)
function kilometers(a, b) {
  const rad = (d) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

function appearanceTags(appearance) {
  if (appearance?.extractStatus !== 'SUCCESS') return []
  const { top, bottom, shoes, features } = appearance
  const features_ = (features ?? '').split(',').map((f) => f.trim())
  return [top?.text, bottom?.text, shoes?.text, ...features_].filter(Boolean).slice(0, MAX_TAGS)
}

const visibilityOf = (alert) => alert.visibility ?? 'PUBLIC'
const sourcesOf = (alert) => alert.sources ?? [alert.source]
const coordPrecisionOf = (alert) => alert.coordPrecision ?? 'EXACT'

function summary(alert, distanceKm) {
  const { missingPerson: p, appearance } = alert
  return {
    alertId: alert.alertId,
    source: alert.source,
    isTest: alert.isTest,
    sources: sourcesOf(alert),
    coordPrecision: coordPrecisionOf(alert),
    status: alert.status,
    regionName: alert.regionName,
    lastSeenAddr: alert.lastSeenAddr,
    lastSeenLat: alert.lastSeenLat,
    lastSeenLng: alert.lastSeenLng,
    issuedAt: alert.issuedAt,
    distanceKm,
    missingPerson: p && {
      nameMasked: p.nameMasked,
      gender: p.gender,
      age: p.age,
      photoUrl: p.photoUrl,
    },
    appearanceTags: appearanceTags(appearance),
    extractStatus: appearance?.extractStatus ?? null,
  }
}

// GET /api/alerts 목: 공개 경보만. 위치가 있으면 반경 안·거리순(좌표 없는 NONE은 뺀다),
// 없으면 전체·최근 발령순(distanceKm null)
export function listAlertsMock({ lat, lng, radiusKm } = {}) {
  const active = alerts.filter((a) => a.status === 'ACTIVE' && visibilityOf(a) === 'PUBLIC')
  if (lat == null || lng == null) {
    return active
      .toSorted((a, b) => new Date(b.issuedAt) - new Date(a.issuedAt))
      .map((a) => summary(a, null))
  }
  const radius = RADIUS_OPTIONS.includes(radiusKm) ? radiusKm : 2
  return active
    .filter((a) => coordPrecisionOf(a) !== 'NONE')
    .map((a) => [a, kilometers({ lat, lng }, { lat: a.lastSeenLat, lng: a.lastSeenLng })])
    .filter(([, km]) => km <= radius)
    .toSorted(([, x], [, y]) => x - y)
    .map(([a, km]) => summary(a, Math.round(km * 10) / 10))
}

// GET /api/alerts/{id} 목: 해제·검증 전이거나 없으면 null(서버의 404 ALERT_NOT_FOUND)
export function alertDetailMock(alertId) {
  const found = alerts.find((a) => a.alertId === Number(alertId))
  if (found?.status !== 'ACTIVE' || visibilityOf(found) === 'PENDING_REVIEW') return null
  const { visibility, ...detail } = found
  return {
    ...detail,
    sources: sourcesOf(found),
    coordPrecision: coordPrecisionOf(found),
    joinable: visibility === undefined || visibility === 'PUBLIC',
  }
}
