import {
  Briefcase01Icon,
  Calendar03Icon,
  Link01Icon,
  LockKeyIcon,
  SmileIcon,
  SparklesIcon,
  TaskDone01Icon,
} from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'
import type { ChannelKind } from '@/api/types'
import { Icon } from '@/components/Icon'

/** What each kind turns on at first. Every line stays a switch in Channel settings. */
export const KINDS: {
  kind: ChannelKind
  name: string
  blurb: string
  icon: IconSvgElement
  parts: [IconSvgElement, string][]
}[] = [
  {
    kind: 'work',
    name: 'Work',
    blurb: 'A team, a company or a client project.',
    icon: Briefcase01Icon,
    parts: [
      [Calendar03Icon, 'Calendar'],
      [TaskDone01Icon, 'Tasks'],
      [LockKeyIcon, 'Admins invite'],
    ],
  },
  {
    kind: 'friends',
    name: 'Friends',
    blurb: 'Friends, a gaming group or a club.',
    icon: SmileIcon,
    parts: [
      [Calendar03Icon, 'Calendar'],
      [SparklesIcon, 'Special-day themes and big emoji'],
      [Link01Icon, 'Anyone invites'],
    ],
  },
]

/**
 * Work or Friends, as two cards side by side (stacked on a phone): what the channel is for, and
 * what it starts with. A radio group under the hood, so arrows move between them.
 */
export function ChannelKindPicker({
  value,
  onChange,
}: {
  value: ChannelKind
  onChange: (kind: ChannelKind) => void
}) {
  return (
    <fieldset className="grid gap-3 sm:grid-cols-2" data-kind-picker>
      <legend className="sr-only">What the channel is for</legend>
      {KINDS.map((each) => {
        const on = value === each.kind
        return (
          <label
            key={each.kind}
            data-kind={each.kind}
            className={`relative flex cursor-pointer flex-col gap-4 rounded-[20px] border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-(--ts-accent) ${
              on
                ? 'border-(--ts-accent)/45 bg-(--ts-accent)/[0.06]'
                : 'border-(--ts-line) bg-white/[0.02] hover:bg-white/[0.04]'
            }`}
          >
            <input
              type="radio"
              name="channel-kind"
              value={each.kind}
              checked={on}
              onChange={() => onChange(each.kind)}
              className="sr-only"
            />
            <span className="flex items-start justify-between gap-3">
              <span
                className={`grid size-10 place-items-center rounded-[8.8px] border ${
                  on
                    ? 'border-(--ts-accent)/35 bg-linear-to-b from-(--ts-accent)/[0.22] to-(--ts-accent)/[0.12] text-[#b6f5e4]'
                    : 'border-white/[0.08] bg-white/[0.04] text-(--ts-text-2)'
                }`}
              >
                <Icon icon={each.icon} size={20} />
              </span>
              <span
                aria-hidden
                className={`grid size-5 place-items-center rounded-full border ${
                  on ? 'border-(--ts-accent)' : 'border-white/25'
                }`}
              >
                {on && <span className="size-2.5 rounded-full bg-(--ts-accent)" />}
              </span>
            </span>
            <span className="flex flex-col gap-1">
              <span className="text-[15px] leading-5 font-semibold">{each.name}</span>
              <span className="text-[13px] leading-5 text-(--ts-text-2)">{each.blurb}</span>
            </span>
            <ul className="flex flex-col gap-2 border-t border-white/[0.07] pt-3">
              {each.parts.map(([icon, words]) => (
                <li
                  key={words}
                  className="flex items-center gap-2.5 text-[13px] leading-5 text-(--ts-text-2)"
                >
                  <span className="grid shrink-0 text-(--ts-text-3)">
                    <Icon icon={icon} size={14} />
                  </span>
                  {words}
                </li>
              ))}
            </ul>
          </label>
        )
      })}
    </fieldset>
  )
}
