import test from 'node:test'
import assert from 'node:assert/strict'

// 브라우저 기록과 Vue Router가 기록에 남기는 값(position, back)을 흉내 낸다
async function setup(first = '/', startAt = 0) {
  const nav = await import(`./navigation.js?${Math.random()}`)
  const entries = [{ position: startAt, back: null, current: first }]
  let i = 0
  const hooks = new Set([nav.rememberRoot])
  const settle = () => [...hooks].forEach((h) => h())
  globalThis.history = {
    get state() {
      return entries[i]
    },
    replaceState: (s) => (entries[i] = s),
  }
  const full = (to) =>
    typeof to === 'string'
      ? to
      : to.path +
        (to.query && Object.keys(to.query).length ? '?' + new URLSearchParams(to.query) : '')
  const router = {
    get currentRoute() {
      return { value: this.resolve(entries[i].current) }
    },
    options: { history: { replace: (to) => (entries[i] = { ...entries[i], current: to }) } },
    resolve(to) {
      const [path, search = ''] = full(to).split('?')
      return { path, query: Object.fromEntries(new URLSearchParams(search)), fullPath: full(to) }
    },
    push(to) {
      entries.splice(i + 1)
      entries.push({
        position: entries[i].position + 1,
        back: entries[i].current,
        current: full(to),
      })
      i++
      settle()
    },
    replace(to) {
      entries[i] = { ...entries[i], current: full(to) }
      settle()
    },
    go(n) {
      i += n
      const target = nav.takeRootTarget()
      if (target) this.replace(target)
      else settle()
    },
    afterEach(h) {
      hooks.add(h)
      return () => hooks.delete(h)
    },
  }
  settle()
  const stack = () => entries.slice(0, i + 1).map((e) => e.current)
  return { nav, router, stack }
}

test('탭을 여러 번 옮겨도 쌓이지 않는다', async () => {
  const { nav, router, stack } = await setup()
  for (const to of ['/status', '/my', '/', '/status']) await nav.goRoot(router, to)
  assert.deepEqual(stack(), ['/status'])
})

test('상세를 열고 닫기를 되풀이해도 목록만 남는다', async () => {
  const { nav, router, stack } = await setup()
  for (let n = 0; n < 3; n++) {
    await nav.openScreen(router, '/alerts/1')
    assert.deepEqual(stack(), ['/', '/alerts/1'])
    await nav.goBack(router, '/')
  }
  assert.deepEqual(stack(), ['/'])
})

test('링크로 바로 연 상세에서 뒤로 가면 홈으로 바뀐다', async () => {
  const { nav, router, stack } = await setup('/alerts/1', 7)
  assert.equal(nav.previousPath(), null)
  await nav.goBack(router, '/')
  assert.deepEqual(stack(), ['/'])
})

test('수색을 마치면 상세와 수색 화면을 걷어 내고 수색 현황만 남긴다', async () => {
  const { nav, router, stack } = await setup()
  router.push('/alerts/1')
  router.push('/alerts/1/searching')
  await nav.goRoot(router, { path: '/status', query: { alertId: '1' } })
  assert.deepEqual(stack(), ['/status?alertId=1'])
})

test('수색과 상세를 오가도 번갈아 쌓이지 않는다', async () => {
  const { nav, router, stack } = await setup()
  router.push('/alerts/1')
  for (let n = 0; n < 3; n++) {
    await nav.openScreen(router, '/alerts/1/searching')
    await nav.openScreen(router, '/alerts/1')
  }
  assert.deepEqual(stack(), ['/', '/alerts/1'])
})

test('제보를 마치면 상세가 두 번 남지 않는다', async () => {
  const { nav, router, stack } = await setup()
  router.push('/alerts/1')
  router.push('/alerts/1/report')
  await nav.closeTo(router, '/alerts/1')
  assert.deepEqual(stack(), ['/', '/alerts/1'])
})

test('알림으로 앱을 처음 열면 상세 밑에 홈이 깔린다', async () => {
  const { nav, router, stack } = await setup('/alerts/7?from=push', 3)
  await nav.settleFromPush(router, '/')
  assert.deepEqual(stack(), ['/', '/alerts/7'])
  assert.equal(nav.previousPath(), '/')
  await nav.goBack(router, '/')
  assert.deepEqual(stack(), ['/'])
})

test('수색 중에 알림을 누르면 수색 화면이 아래에 남는다', async () => {
  const { nav, router, stack } = await setup()
  router.push('/alerts/1')
  router.push('/alerts/1/searching')
  await nav.openFromPush(router, 7)
  await nav.settleFromPush(router, '/')
  assert.deepEqual(stack(), ['/', '/alerts/1', '/alerts/1/searching', '/alerts/7'])
  await nav.goBack(router, '/')
  assert.deepEqual(stack(), ['/', '/alerts/1', '/alerts/1/searching'])
})

test('보고 있던 경보의 알림을 누르면 상세가 쌓이지 않는다', async () => {
  const { nav, router, stack } = await setup()
  router.push('/alerts/7')
  await nav.openFromPush(router, 7)
  assert.deepEqual(stack(), ['/', '/alerts/7?from=push'])
  await nav.settleFromPush(router, '/')
  assert.deepEqual(stack(), ['/', '/alerts/7'])
})
