// 목 데이터 시각을 현재 기준으로 만든다
export const minutesAgo = (min) => new Date(Date.now() - min * 60000).toISOString()
