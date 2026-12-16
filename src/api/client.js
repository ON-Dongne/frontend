const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api'

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * 모든 API 호출은 이 함수를 거친다.
 * mock: 목 모드에서 돌려줄 값 (값 또는 함수)
 */
export async function request(method, path, { params, body, mock } = {}) {
  if (USE_MOCK) {
    await delay(150)
    const data = typeof mock === 'function' ? mock() : mock
    return data === undefined ? null : structuredClone(data)
  }

  const query = params ? `?${new URLSearchParams(params)}` : ''
  const token = localStorage.getItem('accessToken')
  const res = await fetch(`${BASE_URL}${path}${query}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw new Error(`${method} ${path} ${res.status}`)
  return res.status === 204 ? null : res.json()
}
