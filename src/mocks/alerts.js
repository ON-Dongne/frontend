// ERD: ALERTS + MISSING_PERSONS + APPEARANCES
import { minutesAgo } from './time'

export const alerts = [
  {
    alertId: 1,
    source: 'TEST',
    status: 'ACTIVE',
    regionName: '서울특별시 강남구 역삼동',
    lastSeenAddr: '역삼동 ○○공원 인근',
    lastSeenLat: 37.5006,
    lastSeenLng: 127.0364,
    rawMessage:
      '[실종경보] 역삼동 ○○공원 인근에서 배회 중 실종된 김○○ 씨(남, 78세)를 찾습니다. 170cm, 마른 체형, 회색 점퍼, 검정 바지, 흰 운동화, 안경 착용.',
    issuedAt: minutesAgo(32),
    releasedAt: null,
    distanceKm: 1.2,
    searcherCount: 38,
    missingPerson: {
      personId: 1,
      targetType: 'DEMENTIA',
      nameMasked: '김○○',
      gender: 'M',
      age: 78,
      photoUrl: null,
    },
    appearance: {
      heightCm: 170,
      bodyType: '마른 편',
      top: '회색 점퍼',
      bottom: '검정 바지',
      shoes: '흰 운동화',
      features: '안경',
      extractStatus: 'SUCCESS',
    },
  },
  {
    alertId: 2,
    source: 'TEST',
    status: 'RELEASED',
    regionName: '서울특별시 강남구 역삼동',
    lastSeenAddr: '역삼역 3번 출구',
    lastSeenLat: 37.5007,
    lastSeenLng: 127.0365,
    rawMessage: '[실종경보] 역삼역 인근에서 실종된 이○○ 양(여, 9세)을 찾습니다.',
    issuedAt: minutesAgo(60 * 26),
    releasedAt: minutesAgo(60 * 24),
    distanceKm: 0.8,
    searcherCount: 0,
    missingPerson: null,
    appearance: null,
  },
]
