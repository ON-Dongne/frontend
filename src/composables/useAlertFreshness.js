import { ref } from 'vue'

// 해제된 경보가 늦은 응답이나 뒤로 가기로 다시 보이지 않게 한다 (001 US3, FR-020, research 2-3)

// 상세에서 404(종료되었거나 없음)를 확인한 경보 번호. 화면을 옮겨도 남고 새로 고치면 비워진다.
// 실종자 정보는 담지 않고 번호만 둔다.
const endedAlertIds = ref(new Set())

const isEnded = (alertId) => endedAlertIds.value.has(Number(alertId))
const markEnded = (alertId) => endedAlertIds.value.add(Number(alertId))
const withoutEnded = (alerts) => alerts.filter((a) => !isEnded(a.alertId))

// 요청을 보낼 때 begin()으로 순번을 받고, 응답이 오면 isLatest(순번)일 때만 화면에 반영한다.
// 순번은 화면마다 따로 센다.
export function useAlertFreshness() {
  let last = 0
  const begin = () => ++last
  const isLatest = (seq) => seq === last

  return { begin, isLatest, isEnded, markEnded, withoutEnded }
}
