/**
 * 알림을 켤 수 있는지와 켜져 있는지 (007 contracts/frontend-push.md 3장). 위에서부터 먼저 맞는 것을 쓴다.
 * saved: 이 휴대폰에 적어 둔 등록 정보. 켠 적이 없으면 null
 */
export function pushState({ config, supported, ios, standalone, permission, saved }) {
  if (!config?.enabled) return 'HIDDEN' // 서버에 서명 키가 없다. 알림과 관련된 것을 보이지 않는다
  if (ios && !standalone) return 'NEEDS_INSTALL' // 아이폰은 홈 화면에 추가해야 받을 수 있다
  if (!supported) return 'UNSUPPORTED'
  if (permission === 'denied') return 'BLOCKED'
  return saved && permission === 'granted' ? 'ON' : 'OFF'
}
