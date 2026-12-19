import type { ReactNode } from 'react'
import { Navigate, useParams } from 'react-router'
import { useChannel } from '@/api/queries'
import type { MyChannel } from '@/api/types'
import { Panel } from '@/components/Panel'
import { PhoneBar } from '@/features/room/routes'
import { useIsPhone } from '@/lib/media'
import { channelTools, type Tool } from './ToolRows'

/**
 * `/c/:channelId/calendar` and `/tasks`: the tool, when the channel has it on. Turned off (or never
 * on), the address goes back to the channel's rooms, also while someone has it open.
 */
export function ToolRoute({ tool, render }: { tool: Tool; render: (channel: MyChannel) => ReactNode }) {
  const { channelId = '' } = useParams()
  const channel = useChannel(channelId)
  if (!channel) return null
  if (!channelTools(channel).includes(tool)) return <Navigate to={`/c/${channelId}`} replace />
  return <>{render(channel)}</>
}

/**
 * One panel in the stage's and the chat's place: a tool has no room chat beside it. The header
 * holds the title, a quiet line under it and the tool's own controls on the right.
 */
export function ToolScreen({
  channel,
  name,
  title,
  subtitle,
  actions,
  aside,
  oneLine = false,
  children,
}: {
  channel: MyChannel
  /** Names the panel for the layout audit. */
  name: Tool
  title: ReactNode
  subtitle: ReactNode
  actions?: ReactNode
  /** Desktop: a column of its own in the chat's place (a Panel), e.g. the picked meeting. */
  aside?: ReactNode
  /** Keeps the actions on the title's line; a long title shortens instead. */
  oneLine?: boolean
  children: ReactNode
}) {
  const isPhone = useIsPhone()
  return (
    <>
      {isPhone && <PhoneBar channel={channel} />}
      <Panel
        as="section"
        name={name}
        label={typeof title === 'string' ? title : undefined}
        className={isPhone ? 'mx-3 mb-3 flex-1' : aside ? 'col-[3]' : 'col-[3/-1]'}
      >
        <header
          className={`flex shrink-0 items-start justify-between gap-x-4 gap-y-3 px-2 pt-1 ${oneLine ? '' : 'flex-wrap'}`}
        >
          <div className={`flex min-w-0 flex-col gap-1 ${oneLine ? 'flex-1' : ''}`}>
            <h1 className="-mx-3 -my-1 truncate px-3 py-1 text-[28px] leading-9 font-semibold tracking-[-0.02em] text-(--ts-text)">
              {title}
            </h1>
            <p className="ts-nums truncate text-[13px] leading-5 text-(--ts-text-3)">{subtitle}</p>
          </div>
          {actions}
        </header>
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </Panel>
      {!isPhone && aside}
    </>
  )
}

/** The panel's open canvas with nothing on it yet: one line and a quieter one, no box. */
export function ToolEmpty({ title, body }: { title: string; body: string }) {
  return (
    <div className="grid flex-1 place-items-center p-4">
      <div className="flex max-w-[420px] flex-col items-center text-center">
        <p className="text-[15px] leading-5 font-medium">{title}</p>
        <p className="mt-1 text-[13px] leading-5 text-pretty text-(--ts-text-2)">{body}</p>
      </div>
    </div>
  )
}
