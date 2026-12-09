/** A tiny typed fetch wrapper for `/api`. Cookies carry the session (`ts_session`). */

export class ApiError extends Error {
  readonly status: number
  readonly code: string | undefined

  constructor(status: number, message: string, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'

function errorMessage(body: unknown, fallback: string): { message: string; code?: string } {
  if (body && typeof body === 'object') {
    let record = body as Record<string, unknown>
    // The API answers `{ error: { code, message } }`.
    if (record.error && typeof record.error === 'object') record = record.error as Record<string, unknown>
    const message = typeof record.message === 'string' ? record.message : undefined
    const error = typeof record.error === 'string' ? record.error : undefined
    const code = typeof record.code === 'string' ? record.code : undefined
    return { message: message ?? error ?? fallback, code }
  }
  return { message: fallback }
}

export async function request(method: Method, path: string, body?: unknown): Promise<unknown> {
  const init: RequestInit = { method, credentials: 'same-origin', headers: { Accept: 'application/json' } }
  if (body !== undefined) {
    // State-changing requests must be JSON: the API relies on it against form CSRF.
    init.headers = { ...init.headers, 'Content-Type': 'application/json' }
    init.body = JSON.stringify(body)
  }
  const response = await fetch(`/api${path}`, init)
  const text = await response.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }
  if (!response.ok) {
    const { message, code } = errorMessage(data, response.statusText || `HTTP ${response.status}`)
    throw new ApiError(response.status, message, code)
  }
  return data
}

/** Reads `body[key]` when the API wraps a value (`{ rooms: [...] }`), else the body itself. */
export function unwrap(body: unknown, key: string): unknown {
  if (body && typeof body === 'object' && !Array.isArray(body) && key in body) {
    return (body as Record<string, unknown>)[key]
  }
  return body
}

export const isUnauthorized = (error: unknown) => error instanceof ApiError && error.status === 401
