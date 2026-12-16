// ERD: USERS, SEARCH_SESSIONS
import { minutesAgo } from './time'

export const me = {
  userId: 1,
  nickname: '민주',
  role: 'USER',
  alertRadiusKm: 2,
  dongName: '역삼동',
}

export const mySearches = {
  totalCount: 7,
  totalMinutes: 300,
  items: [
    {
      sessionId: 7,
      alertName: '김○○',
      zoneName: 'D-4',
      startedAt: minutesAgo(60 * 24 * 6),
      result: 'ACTIVE',
    },
    {
      sessionId: 6,
      alertName: '이○○',
      zoneName: 'B-2',
      startedAt: '2026-11-28T10:00:00+09:00',
      result: 'FOUND',
    },
    {
      sessionId: 5,
      alertName: '박○○',
      zoneName: 'C-5',
      startedAt: '2026-11-03T19:00:00+09:00',
      result: 'RELEASED',
    },
  ],
}
