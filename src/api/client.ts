/** A tiny typed fetch wrapper for `/api`. Cookies carry the session (`ts_session`). */

export class ApiError extends Error {
  readonly status: number
  readonly code: string | undefined
  /** Seconds until it may be tried again, when the API says (slow mode). */
  readonly retryAfter: number | undefined

  constructor(status: number, message: string, code?: string, retryAfter?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.retryAfter = retryAfter
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

function errorMessage(
  body: unknown,
  fallback: string,
): { message: string; code?: string; retryAfter?: number } {
  if (body && typeof body === 'object') {
    let record = body as Record<string, unknown>
    // The API answers `{ error: { code, message } }`.
    if (record.error && typeof record.error === 'object') record = record.error as Record<string, unknown>
    const message = typeof record.message === 'string' ? record.message : undefined
    const error = typeof record.error === 'string' ? record.error : undefined
    const code = typeof record.code === 'string' ? record.code : undefined
    const retryAfter = typeof record.retryAfter === 'number' ? record.retryAfter : undefined
    return { message: message ?? error ?? fallback, code, retryAfter }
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
    const { message, code, retryAfter } = errorMessage(data, response.statusText || `HTTP ${response.status}`)
    throw new ApiError(response.status, message, code, retryAfter)
  }
  // The response shape is the API's contract (docs/ARCHITECTURE.md), mirrored in ./types.
  return data as T
}

/**
 * Sends a file's bytes as the body, with its type as `Content-Type` (`POST /rooms/:id/files`).
 * A form on another site cannot send these types without CORS, so the JSON rule is not needed.
 */
export async function upload<T>(
  path: string,
  blob: Blob,
  type: string,
  signal?: AbortSignal,
  method: 'POST' | 'PUT' = 'POST',
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: { Accept: 'application/json', 'Content-Type': type },
    body: blob,
    signal,
  })
  let data: unknown = null
  try {
    data = await response.json()
  } catch {
    // An empty or non-JSON answer (a proxy's error page): the status says enough.
  }
  if (!response.ok) {
    const { message, code, retryAfter } = errorMessage(data, response.statusText || `HTTP ${response.status}`)
    throw new ApiError(response.status, message, code, retryAfter)
  }
  return data as T
}

export const isUnauthorized = (error: unknown) => error instanceof ApiError && error.status === 401

export const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404

/** The API's error code, when the error came from it. */
export const errorCode = (error: unknown) => (error instanceof ApiError ? error.code : undefined)
