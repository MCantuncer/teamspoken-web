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

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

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

/**
 * Sends one request. Every state-changing request carries a JSON body (an empty object when it
 * has nothing to say): the API refuses anything else, which is what blocks form CSRF.
 */
export async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, credentials: 'same-origin', headers: { Accept: 'application/json' } }
  if (method !== 'GET') body ??= {}
  if (body !== undefined) {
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
  // The response shape is the API's contract (docs/ARCHITECTURE.md), mirrored in ./types.
  return data as T
}

export const isUnauthorized = (error: unknown) => error instanceof ApiError && error.status === 401

export const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404

/** The API's error code, when the error came from it. */
export const errorCode = (error: unknown) => (error instanceof ApiError ? error.code : undefined)
