const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api'

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const hooks = {
  onUnauthorized: null,
  onToast: null,
}

export class ApiError extends Error {
  constructor({ status = 0, code = 'INTERNAL_ERROR', message = '요청 처리 중 오류가 발생했습니다.', fieldErrors = null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }
}

export function configureClientHooks({ onUnauthorized, onToast } = {}) {
  hooks.onUnauthorized = onUnauthorized ?? null
  hooks.onToast = onToast ?? null
}

export function notifyUnauthorized(err) {
  hooks.onUnauthorized?.(err)
}

function buildQuery(params) {
  if (!params) return ''
  const sp = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      sp.set(key, String(value))
    }
  }
  const serialized = sp.toString()
  return serialized ? `?${serialized}` : ''
}

function defaultMessageForStatus(status) {
  if (status === 401) return '로그인이 필요합니다.'
  if (status === 403) return '권한이 없습니다.'
  if (status === 404) return '요청한 정보를 찾을 수 없습니다.'
  if (status === 413) return '업로드할 수 있는 크기를 넘었습니다.'
  if (status >= 500) return '잠시 후 다시 시도해 주세요.'
  return '요청을 처리하지 못했습니다.'
}

function notifyErrorSideEffects(err, { silentAuth, suppressToast }) {
  if (err.status === 401 && err.code !== 'KAKAO_AUTH_FAILED' && !silentAuth) {
    hooks.onUnauthorized?.(err)
    return
  }
  if ((err.status === 0 && err.code !== 'ABORTED') || err.status >= 500) {
    if (!suppressToast) {
      hooks.onToast?.(err.message, 'error')
    }
  }
}

/**
 * 모든 API 호출은 이 함수를 거친다 (contracts/frontend-common.md 1절).
 */
export async function request(
  method,
  path,
  {
    params,
    body,
    headers: extraHeaders,
    signal: externalSignal,
    timeoutMs = 10000,
    suppressToast = false,
    silentAuth = false,
    auth = true, // false면 로그인 토큰을 붙이지 않는다 (007 알림 등록)
    mock,
    mockError,
  } = {},
) {
  if (USE_MOCK) {
    await delay(150)
    if (mockError) {
      const errData = typeof mockError === 'function' ? mockError() : mockError
      const err = new ApiError(errData)
      notifyErrorSideEffects(err, { silentAuth, suppressToast })
      throw err
    }
    const data = typeof mock === 'function' ? mock() : mock
    return data === undefined ? null : structuredClone(data)
  }

  const query = buildQuery(params)
  const token = auth ? localStorage.getItem('accessToken') : null
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  const requestHeaders = {
    ...(body !== undefined && !isFormData && { 'Content-Type': 'application/json' }),
    ...(token && { Authorization: `Bearer ${token}` }),
    ...extraHeaders,
  }

  const controller = new AbortController()
  let timedOut = false
  let abortedExternally = false

  const onExternalAbort = () => {
    abortedExternally = true
    controller.abort()
  }

  if (externalSignal) {
    if (externalSignal.aborted) {
      throw new ApiError({ status: 0, code: 'ABORTED', message: '요청이 취소되었습니다.' })
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true })
  }

  const timerId =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true
          controller.abort()
        }, timeoutMs)
      : null

  let res
  try {
    res = await fetch(`${BASE_URL}${path}${query}`, {
      method,
      headers: requestHeaders,
      signal: controller.signal,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    })
  } catch {
    if (abortedExternally) {
      throw new ApiError({ status: 0, code: 'ABORTED', message: '요청이 취소되었습니다.' })
    }
    const err = timedOut
      ? new ApiError({ status: 0, code: 'TIMEOUT', message: '응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.' })
      : new ApiError({ status: 0, code: 'NETWORK_ERROR', message: '인터넷 연결을 확인해 주세요.' })
    notifyErrorSideEffects(err, { silentAuth, suppressToast })
    throw err
  } finally {
    if (timerId !== null) clearTimeout(timerId)
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort)
  }

  if (!res.ok) {
    let payload = null
    try {
      payload = await res.json()
    } catch {
      // 비-JSON 오류 본문은 기본 상태 메시지로 대체한다
    }
    const err = new ApiError({
      status: payload?.status ?? res.status,
      code: payload?.code ?? (res.status === 401 ? 'UNAUTHORIZED' : 'INTERNAL_ERROR'),
      message: payload?.message ?? defaultMessageForStatus(res.status),
      fieldErrors: payload?.fieldErrors ?? null,
    })
    notifyErrorSideEffects(err, { silentAuth, suppressToast })
    throw err
  }

  if (res.status === 204) return null
  try {
    return await res.json()
  } catch {
    const err = new ApiError({
      status: res.status,
      code: 'INTERNAL_ERROR',
      message: defaultMessageForStatus(res.status),
    })
    notifyErrorSideEffects(err, { silentAuth, suppressToast })
    throw err
  }
}
