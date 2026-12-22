// 005 파기 상태 문구 (data-model.md 4장). 해제 버튼과 해제 결과 표시가 같이 쓴다
export const PURGE_LABEL = {
  IN_PROGRESS: '파기 진행 중',
  VERIFYING: '파기 확인 중',
  RETRY_NEEDED: '파기 재시도 필요',
  COMPLETED: '해제 완료',
}

export const DOMAIN_LABEL = { ALERT: '경보', SEARCH: '수색', DENSITY: '밀집도', REPORT: '제보' }

/** 해제 한 건의 파기 상태 문구. 재시도가 필요하면 끝나지 않은 도메인을 붙인다 */
export function purgeText(item) {
  const label = PURGE_LABEL[item.purgeStatus] ?? item.purgeStatus
  if (item.purgeStatus !== 'RETRY_NEEDED') return label
  const left = (item.steps ?? []).filter((s) => s.status !== 'DONE').map((s) => DOMAIN_LABEL[s.domain] ?? s.domain)
  return left.length ? `${label}(남은 도메인: ${left.join(', ')})` : label
}

// 해제 근거 문구. 확인 단계(ReleaseConfirmDialog)의 선택지와 같다
export const REASON_LABEL = {
  FOUND: '실종자 발견',
  SOURCE_CONFIRMED: '출처에서 해제 확인',
  ERROR_OR_TEST: '오발령 또는 시험',
}
