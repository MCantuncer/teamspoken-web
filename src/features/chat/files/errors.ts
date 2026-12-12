import { errorCode } from '@/api/client'

/** A short sentence for a failed upload, in the toast's description. */
export function uploadError(error: unknown): string {
  switch (errorCode(error)) {
    case 'chat_disabled':
      return 'An admin turned chat off in this room.'
    case 'storage_full':
      return 'This server has no room for more files.'
    case 'daily_limit':
      return 'You have sent all the files you can today. Try again tomorrow.'
    case 'user_storage_full':
      return 'You have no room left for more files.'
    case 'new_account_daily_limit':
      return 'New accounts can send 5 files a day. Try again tomorrow.'
    case 'on_hold':
      return 'Your account is on hold while a report is reviewed.'
    case 'files_off':
      return 'Images and voice messages are off on this server.'
    case 'rate_limited':
      return 'Too many files at once. Try again in a minute.'
    default:
      return error instanceof Error && error.message ? error.message : 'Try again.'
  }
}
