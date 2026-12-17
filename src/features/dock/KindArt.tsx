import type { ChannelKind } from '@/api/types'
import { Face } from '@/components/Face'
import { FluentEmoji } from '@/features/chat/emoji/FluentEmoji'
import { emojiKey } from '@/features/chat/emoji/fluent'
import { portrait } from '@/lib/portrait/portrait'

/** Each kind's own light: cool and even for Work, warm and loose for Friends. */
const HUE: Record<ChannelKind, number> = { work: 192, friends: 328 }
const SEED: Record<ChannelKind, string> = { work: 'kind-work-3', friends: 'kind-friends-7' }

/** A task's flow: two steps passed, the current one lit, two ahead. */
const BEADS = [
  ['todo', 1],
  ['doing', 1],
  ['review', 2],
  ['test', 0],
  ['done', 0],
] as const

const emoji = (char: string, className: string) => (
  <FluentEmoji emoji={char} file={emojiKey(char)} className={className} />
)

/** A glimpse of the channel inside: real faces, a meeting and a task for Work; a call and a cheer for Friends. */
export function KindGlimpse({ kind, on }: { kind: ChannelKind; on: boolean }) {
  return (
    <span
      aria-hidden
      className={`relative block h-[92px] overflow-hidden rounded-[14px] border border-white/[0.06] bg-(--ts-bg) transition-opacity duration-300 ${
        on ? 'opacity-100' : 'opacity-60'
      }`}
    >
      {/* The light runs past every edge, so its blur never thins out into a dark corner. */}
      <img
        src={portrait(SEED[kind], HUE[kind]).src}
        alt=""
        className="absolute -inset-6 size-[calc(100%+3rem)] max-w-none object-cover opacity-70 blur-[6px]"
      />
      <span className="absolute inset-0 bg-linear-to-b from-transparent to-black/35" />
      {kind === 'work' ? (
        <span className="absolute inset-0 flex flex-col justify-center gap-2.5 px-3.5">
          <span className="flex items-center gap-2 self-start rounded-[8px] border border-(--ts-accent)/40 bg-black/35 py-1 pr-2.5 pl-2 text-[11px] leading-4 backdrop-blur-sm">
            <span className="h-3 w-[3px] rounded-full bg-(--ts-accent)" />
            <span className="font-semibold text-white/90">Planning</span>
            <span className="tabular-nums text-white/55">10:00</span>
          </span>
          <span className="flex items-center justify-between">
            <span className="flex items-center gap-1">
              {BEADS.map(([id, state], index) => (
                <span key={id} className="flex items-center gap-1">
                  {index > 0 && (
                    <span className={`h-px w-2 ${state ? 'bg-(--ts-accent)/60' : 'bg-white/20'}`} />
                  )}
                  <span
                    className={
                      state === 2
                        ? 'size-2.5 rounded-full border border-(--ts-accent)/70 bg-(--ts-accent)/30 shadow-[0_0_8px_var(--ts-accent)]'
                        : state
                          ? 'size-[5px] rounded-full bg-(--ts-accent)'
                          : 'size-[5px] rounded-full border border-white/35'
                    }
                  />
                </span>
              ))}
            </span>
            <span className="flex -space-x-1.5">
              <Face userId="kind-w-1" name="Priya" size={22} />
              <Face userId="kind-w-2" name="Jon" size={22} />
              <Face userId="kind-w-3" name="Noor" size={22} />
            </span>
          </span>
        </span>
      ) : (
        <span className="absolute inset-0 flex items-center justify-center gap-3">
          <Face userId="kind-f-1" name="Maya" size={30} />
          <Face userId="kind-f-2" name="Leo" size={36} speaking />
          <Face userId="kind-f-3" name="Sam" size={30} />
          <span className="absolute top-2.5 left-4 -rotate-12">{emoji('🎉', 'size-7')}</span>
          <span className="absolute right-5 bottom-2.5 rotate-6 opacity-90">{emoji('🔥', 'size-5')}</span>
        </span>
      )}
    </span>
  )
}
