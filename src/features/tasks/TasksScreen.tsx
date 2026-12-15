import type { MyChannel } from '@/api/types'
import { ToolEmpty, ToolScreen } from '@/features/channel/ToolScreen'

/** A channel's Tasks. For now the frame only: no projects yet. */
export function TasksScreen({ channel }: { channel: MyChannel }) {
  return (
    <ToolScreen channel={channel} name="tasks" title="Tasks" subtitle={channel.name}>
      <ToolEmpty title="No projects yet" body={`Projects made in ${channel.name} show here.`} />
    </ToolScreen>
  )
}
