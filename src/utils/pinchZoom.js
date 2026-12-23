// 사진을 두 손가락으로 키우고 옮길 때의 자리 계산 (001 FR-015a).
// 상태는 { scale, x, y }이고 x, y는 화면 가운데에서 밀린 픽셀이다.

export const MIN_SCALE = 1
export const MAX_SCALE = 4
export const RESET = Object.freeze({ scale: MIN_SCALE, x: 0, y: 0 })

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

/** 사진이 자리 밖으로 완전히 밀려나지 않게 잡아 둔다 */
function keepInside({ scale, x, y }, { width, height }) {
  const maxX = ((scale - 1) * width) / 2
  const maxY = ((scale - 1) * height) / 2
  return { scale, x: clamp(x, -maxX, maxX), y: clamp(y, -maxY, maxY) }
}

/** 손가락 사이(at)에 있던 부분이 그 자리에 남도록 키운다. at은 사진 자리 가운데 기준이다 */
export function zoomAt(view, nextScale, at, box) {
  const scale = clamp(nextScale, MIN_SCALE, MAX_SCALE)
  const ratio = scale / view.scale
  return keepInside(
    { scale, x: at.x - (at.x - view.x) * ratio, y: at.y - (at.y - view.y) * ratio },
    box,
  )
}

export const moveBy = (view, dx, dy, box) =>
  keepInside({ ...view, x: view.x + dx, y: view.y + dy }, box)
