import { ref, shallowRef, computed, toValue, watch, onBeforeUnmount } from 'vue'
import { getAlertDensity } from '@/api/density'
import { getAlertRoads } from '@/api/roads'

const NONE = []

/**
 * 한 경보의 발길과 둘레 길을 받아 두 가지 표시(골목길, 네모 칸) 가운데 무엇을 그릴지 정한다
 * (008 contracts/frontend-components.md 3장). 화면을 떠나면 비우고 브라우저 저장소에는 쓰지 않는다.
 * @param alert 지금 보는 경보. coordPrecision이 바뀌면 둘레 길을 다시 받는다
 * @param onGone 해제됐거나 없는 경보일 때 경보 번호로 한 번 부른다
 */
export function useRoadFootprints({ alert, onGone } = {}) {
  const density = shallowRef(null)
  const roads = shallowRef(null)
  const roadsFailed = ref(false)

  let currentId = null
  let densitySeq = 0
  let roadsSeq = 0
  let pushes = 0
  let askedVersion = null
  const goneIds = new Set()

  function gone(alertId) {
    if (currentId === alertId) clear()
    if (goneIds.has(alertId)) return
    goneIds.add(alertId)
    onGone?.(alertId)
  }

  async function loadDensity() {
    const alertId = currentId
    const seq = ++densitySeq
    const pushesBefore = pushes
    try {
      const res = await getAlertDensity(alertId, { suppressToast: true })
      if (!res) return gone(alertId)
      // 기다리는 동안 실시간으로 더 새로운 발길을 받았으면 이 응답은 옛것이다
      if (seq !== densitySeq || pushes !== pushesBefore) return
      density.value = res
      matchVersion()
    } catch (err) {
      if (err?.status === 404 || err?.code === 'ALERT_NOT_FOUND') gone(alertId)
      // 그 밖의 오류는 이미 그린 발길을 두고 다음 재동기화 때 다시 받는다
    }
  }

  async function loadRoads() {
    const alertId = currentId
    const seq = ++roadsSeq
    try {
      const res = await getAlertRoads(alertId, { suppressToast: true })
      if (!res) return gone(alertId)
      if (seq !== roadsSeq) return
      roads.value = res
      roadsFailed.value = false
      matchVersion()
    } catch (err) {
      if (err?.code === 'ALERT_NOT_FOUND') return gone(alertId)
      if (seq === roadsSeq) roadsFailed.value = true
    }
  }

  // 발길과 둘레 길이 다른 판의 길 자료면 둘레 길을 한 번 다시 받는다
  function matchVersion() {
    const version = density.value?.roads?.roadVersion
    if (!version || !roads.value || version === roads.value.roadVersion) return
    if (version === askedVersion) return
    askedVersion = version
    loadRoads()
  }

  /** 이 경보로 바꾼다. 앞 경보의 발길은 바로 지운다 */
  function open(alertId) {
    clear()
    if (alertId == null) return Promise.resolve()
    currentId = Number(alertId)
    return reload()
  }

  function reload() {
    if (currentId === null) return Promise.resolve()
    return Promise.all([loadDensity(), loadRoads()])
  }

  /** DENSITY_UPDATED */
  function apply(message) {
    if (currentId === null || Number(message?.alertId) !== currentId) return
    pushes += 1
    density.value = message
    matchVersion()
  }

  function clear() {
    currentId = null
    densitySeq += 1
    roadsSeq += 1
    askedVersion = null
    density.value = null
    roads.value = null
    roadsFailed.value = false
  }

  watch(
    () => [toValue(alert)?.alertId, toValue(alert)?.coordPrecision],
    ([id, precision], [prevId, prevPrecision]) => {
      if (id === prevId && precision !== prevPrecision && Number(id) === currentId) loadRoads()
    },
  )
  onBeforeUnmount(clear)

  const mode = computed(() => {
    const noFootprintRoads = density.value && !density.value.roads
    const noNearbyRoads = roads.value ? roads.value.status === 'NO_ROAD_DATA' : roadsFailed.value
    return noFootprintRoads || noNearbyRoads ? 'CELLS' : 'ROADS'
  })
  const cells = computed(() => density.value?.cells ?? NONE)
  const lines = computed(() => density.value?.roads?.lines ?? NONE)
  const offRoadCells = computed(() => density.value?.roads?.offRoadCells ?? NONE)
  // 발길을 모르는 동안에는 간 길까지 안 간 길로 보이므로 점선을 내주지 않는다
  const pieces = computed(() => (density.value && roads.value?.pieces) || NONE)
  const roadStatus = computed(() => roads.value?.status ?? null)
  const attribution = computed(() =>
    mode.value === 'ROADS' ? (roads.value?.attribution ?? null) : null,
  )
  // 조회에 성공했을 때만 발길이 없다고 말한다
  const empty = computed(
    () =>
      density.value !== null &&
      !cells.value.length &&
      !lines.value.length &&
      !offRoadCells.value.length,
  )

  return {
    mode,
    roadStatus,
    cells,
    lines,
    offRoadCells,
    pieces,
    attribution,
    empty,
    open,
    reload,
    apply,
    clear,
  }
}
