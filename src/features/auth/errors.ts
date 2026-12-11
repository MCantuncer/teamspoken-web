import { ApiError, errorCode } from '@/api/client'

/** The words for a failed request on an auth page, past the page's own expected errors. */
export function describeAuthError(error: Error): string {
  if (errorCode(error) === 'account_locked') {
    return 'Too many wrong passwords for this account. Try again in 15 minutes.'
  }
  if (error instanceof ApiError && error.status === 429)
    return 'Too many tries. Wait a few minutes, then try again.'
  if (error instanceof ApiError && error.status < 500) return error.message
  return 'The server didn’t answer. Check your connection and try again.'
}
