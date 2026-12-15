import type { MyChannel } from '@/api/types'
import { ToolEmpty, ToolScreen } from '@/features/channel/ToolScreen'
import { isoWeek } from './week'

/**
 * A channel's Calendar. For now the frame only: this month's title, the week, and an empty week
 * until meetings can be made.
 */
export function CalendarScreen({ channel, now = new Date() }: { channel: MyChannel; now?: Date }) {
  const month = now.toLocaleDateString('en-GB', { month: 'long' })
  return (
    <ToolScreen
      channel={channel}
      name="calendar"
      title={
        <>
          {month} <span className="text-(--ts-text-3)">{now.getFullYear()}</span>
        </>
      }
      subtitle={`Week ${isoWeek(now)} · ${channel.name}`}
    >
      <ToolEmpty title="No meetings this week" body={`Meetings planned in ${channel.name} show here.`} />
    </ToolScreen>
  )
}
