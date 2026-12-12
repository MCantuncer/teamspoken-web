import type { Message } from '@/api/types'

/** Whether a message is for me in particular: it names me, or answers one of mine. */
export const isForMe = (
  message: Pick<Message, 'mentions' | 'authorId'> & {
    replyTo: Pick<NonNullable<Message['replyTo']>, 'authorId'> | null
  },
  meId: string,
) => message.authorId !== meId && (message.mentions.includes(meId) || message.replyTo?.authorId === meId)

/** The tab's title: how many rooms have unread messages, then the app's name. */
export const tabTitle = (unread: number) => (unread > 0 ? `(${unread}) Speik` : 'Speik')
