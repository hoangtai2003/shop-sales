import { reportConnection } from './connection.js'

const TIMEOUT = 15_000

/** status 0 là không tới được máy chủ. message là câu tiếng Việt để hiện cho người bán. */
export class ApiError extends Error {
  constructor(status, body) {
    super(body.message)
    this.status = status
    this.code = body.code
    this.data = body
  }
}

const offline = () =>
  new ApiError(0, { code: 'NETWORK', message: 'Mất kết nối. Kiểm tra mạng rồi thử lại.' })

async function request(method, path, { params, body, signal } = {}) {
  const query = new URLSearchParams(
    Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false),
  ).toString()
  const timeout = AbortSignal.timeout(TIMEOUT)
  let response, data
  try {
    response = await fetch(`/api${path}${query && `?${query}`}`, {
      method,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: body && { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
    const isJson = response.headers.get('content-type')?.includes('json')
    data = isJson ? await response.json() : null
  } catch (error) {
    if (signal?.aborted) throw error // màn hình tự bỏ yêu cầu, không phải mất mạng
    reportConnection(false)
    throw offline()
  }
  if (response.status === 401) {
    throw new ApiError(401, { code: 'PASSWORD', message: 'Cần nhập lại mật khẩu. Hãy tải lại trang.' })
  }
  if (!data) {
    // Nginx trả lời thay vì FastAPI không chạy
    reportConnection(false)
    throw offline()
  }
  reportConnection(true)
  if (!response.ok) throw new ApiError(response.status, data)
  return { status: response.status, data }
}

const only = (promise) => promise.then((r) => r.data)
const at = encodeURIComponent

export const api = {
  version: (signal) => only(request('GET', '/version', { signal })),

  suggestProducts: (params, signal) => only(request('GET', '/products', { params, signal })),
  suggestCustomers: (q, signal) => only(request('GET', '/customers', { params: { q }, signal })),

  /** Trả cả status: 201 là đơn mới, 200 là idempotency_key này đã lưu trước đó. */
  createOrder: (body) => request('POST', '/orders', { body }),
  editOrder: (code, body) => only(request('PUT', `/orders/${at(code)}`, { body })),
  orders: (params, signal) => only(request('GET', '/orders', { params, signal })),
  order: (code, signal) => only(request('GET', `/orders/${at(code)}`, { signal })),
  cancelOrder: (code) => only(request('POST', `/orders/${at(code)}/cancel`)),
  restoreOrder: (code) => only(request('POST', `/orders/${at(code)}/restore`)),

  today: (signal) => only(request('GET', '/today', { signal })),
  report: (period, signal) => only(request('GET', '/reports', { params: { period }, signal })),

  debts: (signal) => only(request('GET', '/debts', { signal })),
  debt: (id, signal) => only(request('GET', `/debts/${at(id)}`, { signal })),
  createPayment: (body) => request('POST', '/debt-payments', { body }),
  cancelPayment: (id) => only(request('POST', `/debt-payments/${at(id)}/cancel`)),

  catalog: (signal) => only(request('GET', '/catalog', { signal })),
  editProduct: (id, body) => only(request('PATCH', `/products/${at(id)}`, { body })),
  mergeProduct: (id, targetId) => only(request('POST', `/products/${at(id)}/merge`, { body: { target_id: targetId } })),
}
