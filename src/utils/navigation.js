// 화면 이동 규칙. 탭(홈·수색 현황·마이)이 바닥이고 상세 → 수색 → 제보처럼 안으로 들어갈 때만 쌓는다.
// 바닥 위치(root)를 브라우저 기록에 함께 적어 두어 새로 고친 뒤에도 몇 겹 쌓였는지 안다.

let root = null
let pendingRoot = null

const historyState = () => globalThis.history?.state ?? null
const depth = () => {
  const state = historyState()
  return state && root != null ? Math.max(0, state.position - root) : 0
}
const isPrevious = (router, to) =>
  depth() > 0 && historyState().back === router.resolve(to).fullPath

// router.back()과 go()는 바로 끝나지 않는다. 화면이 실제로 바뀐 뒤 다음 일을 하게 기다린다
function traverse(router, n) {
  return new Promise((resolve) => {
    const off = router.afterEach(() => {
      off()
      resolve()
    })
    router.go(-n)
  })
}

/** 이동이 끝날 때마다 바닥 위치를 기록에 남긴다 (router.afterEach) */
export function rememberRoot() {
  const state = historyState()
  if (state?.position == null) return
  if (state.root != null) {
    root = state.root
    return
  }
  // 바로 앞이 앱 화면이 아니면(처음 열기, 카카오 로그인에서 돌아옴) 여기가 바닥이다
  root = state.back == null ? state.position : Math.min(root ?? state.position, state.position)
  globalThis.history.replaceState({ ...state, root }, '')
}

/** 바닥으로 되돌아온 순간 가려던 탭으로 바꾼다. 중간 화면은 그리지 않는다 (router.beforeEach) */
export function takeRootTarget() {
  const target = pendingRoot
  pendingRoot = null
  return target && historyState()?.position === root ? { ...target, replace: true } : null
}

/** 앱 안의 바로 앞 화면 경로. 없으면 null */
export const previousPath = () => (depth() > 0 ? historyState().back : null)

/** 탭으로 간다. 위에 쌓인 화면을 모두 걷어 내 뒤로 가도 다시 나오지 않는다 */
export function goRoot(router, to) {
  const n = depth()
  if (n === 0) return router.replace(to)
  const { path, query } = router.resolve(to)
  pendingRoot = { path, query }
  return traverse(router, n)
}

/** 뒤로 간다. 링크로 바로 들어와 앞 화면이 없으면 fallback을 연다 */
export function goBack(router, fallback) {
  return depth() > 0 ? traverse(router, 1) : goRoot(router, fallback)
}

/** 안쪽 화면을 연다. 바로 앞 화면이면 새로 쌓지 않고 돌아간다 */
export function openScreen(router, to) {
  return isPrevious(router, to) ? traverse(router, 1) : router.push(to)
}

/** 지금 화면을 닫고 to로 간다. 바로 앞 화면이면 돌아가고, 아니면 지금 화면과 바꾼다 */
export function closeTo(router, to) {
  return isPrevious(router, to) ? traverse(router, 1) : router.replace(to)
}

const fromPush = (alertId) => ({ path: `/alerts/${alertId}`, query: { from: 'push' } })

/** 앱이 열려 있을 때 누른 알림의 경보를 연다. 보던 경보면 쌓지 않고 다시 불러온다 (007) */
export function openFromPush(router, alertId) {
  const to = fromPush(alertId)
  return router.currentRoute.value.path === to.path ? router.replace(to) : router.push(to)
}

/**
 * 알림으로 들어온 상세의 주소에서 표시를 지운다. 알림이 앱을 처음 연 것이면 밑에 홈을 깔아 뒤로 가면 홈이 나온다.
 * 주소만 바꾸므로 홈을 그리거나 위치를 묻지 않는다
 */
export function settleFromPush(router, home) {
  const { path, query } = router.currentRoute.value
  const rest = { ...query }
  delete rest.from
  const to = { path, query: rest }
  if (depth() > 0) return router.replace(to)
  router.options.history.replace(router.resolve(home).fullPath)
  return router.push(to)
}
