// ERD: USERS, SEARCH_SESSIONS (contracts/auth.md, contracts/searches.md)
import { minutesAgo } from './time'

export const me = {
  userId: 1,
  nickname: '민주',
  role: 'USER',
}

export const mySearches = {
  totalCompletedCount: 2,
  totalDistanceM: 2140,
  items: [
    {
      sessionId: 42,
      displayStatus: 'ACTIVE',
      alertId: 1,
      startedAt: minutesAgo(15),
      endedAt: null,
      durationSeconds: 900,
      distanceM: 420,
    },
    {
      sessionId: 41,
      displayStatus: 'COMPLETED',
      alertId: 1,
      startedAt: minutesAgo(60 * 24),
      endedAt: minutesAgo(60 * 24 - 22),
      durationSeconds: 1350,
      distanceM: 1240,
    },
    {
      sessionId: 19,
      displayStatus: 'PURGED',
      alertId: null,
      startedAt: minutesAgo(60 * 48),
      endedAt: minutesAgo(60 * 48 - 15),
      durationSeconds: 900,
      distanceM: 900,
    },
  ],
}
