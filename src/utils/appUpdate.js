// 새 배포를 적용할 시점을 정한다. 화면·스토어 연결은 composables/useAppUpdate.js가 맡는다

const BUSY_ROUTES = new Set(['searching', 'report', 'admin-mock', 'kakao-callback'])

// 새로 고치면 수색이 끊기거나 쓰던 내용이 사라지는 상태인지 (002 research 5-4)
export function isBusyState({ routeName, isSearching, hasPendingFinish, hasPendingStart }) {
  return Boolean(isSearching || hasPendingFinish || hasPendingStart || BUSY_ROUTES.has(routeName))
}

/**
 * 새 서비스 워커가 설치되면 한가할 때 적용하고 화면을 한 번 새로 고친다.
 * isBusy: 이 탭을 지금 새로 고치면 안 되는지
 * isOtherTabBusy: 다른 탭이 수색·작성 중인지. 적용하면 그 탭이 쓰던 옛 파일이 지워지므로 기다린다
 */
export function createAppUpdater({ registration, isBusy, isOtherTabBusy, reload }) {
  let ready = false
  let reloading = false

  async function tryApply() {
    if (!ready || reloading || isBusy()) return
    if (registration.waiting) {
      if (await isOtherTabBusy()) return
      // 확인하는 사이 수색이나 작성을 시작했을 수 있다
      if (isBusy()) return
      registration.waiting?.postMessage({ type: 'SKIP_WAITING' })
      return // 활성화되면 track의 statechange가 다시 부른다
    }
    if (registration.active?.state !== 'activated') return
    reloading = true
    reload()
  }

  function track(worker) {
    // 처음 설치하는 중이면 지금 화면이 이미 최신이다
    if (!worker || !registration.active) return
    const onStateChange = () => {
      if (worker.state !== 'installed' && worker.state !== 'activated') return
      ready = true
      tryApply()
    }
    worker.addEventListener('statechange', onStateChange)
    onStateChange()
  }

  registration.addEventListener('updatefound', () => track(registration.installing))
  track(registration.installing)
  track(registration.waiting)

  return { tryApply }
}
