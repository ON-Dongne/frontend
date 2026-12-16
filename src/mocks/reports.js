// ERD: REPORTS
import { minutesAgo } from './time'

export const reports = [
  {
    reportId: 3,
    alertId: 1,
    alertName: '김○○',
    seenAt: minutesAgo(5),
    description: '버스정류장 쪽으로 걸어감',
    photoUrl: null,
    status: 'FORWARDED',
  },
  {
    reportId: 2,
    alertId: 1,
    alertName: '김○○',
    seenAt: minutesAgo(16),
    description: '편의점 앞에서 봤어요',
    photoUrl: 'mock',
    status: 'NEW',
  },
  {
    reportId: 1,
    alertId: 1,
    alertName: '김○○',
    seenAt: minutesAgo(27),
    description: '광고성 글',
    photoUrl: null,
    status: 'HIDDEN',
  },
]
