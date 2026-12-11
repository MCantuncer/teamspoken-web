import type { Occasion } from './calendar'

/**
 * A special day's mark: words, set high on the stage, in the theme's light. No pictures: the day
 * is named the way a printed programme or a memorial plaque names it, a small date line over one
 * line of text. New Year gets the year itself.
 */
export function DayMark({ occasion }: { occasion: Occasion }) {
  const mark = markOf(occasion)
  return (
    <div aria-hidden className={`ts-day ts-day-${mark.kind}`}>
      {mark.kind === 'year' && <div className="ts-day-year">{mark.title}</div>}
      <div className="ts-day-eyebrow">{mark.eyebrow}</div>
      {mark.kind !== 'year' && <div className="ts-day-title">{mark.title}</div>}
    </div>
  )
}

type Mark =
  | { kind: 'line'; eyebrow: string; title: string }
  | { kind: 'year'; eyebrow: string; title: string }

const id = (occasion: Occasion) => occasion.key.replace(/-\d{4}$/, '')
const yearOf = (occasion: Occasion) => Number(occasion.from.slice(0, 4))

export function markOf(occasion: Occasion): Mark {
  const year = yearOf(occasion)
  switch (id(occasion)) {
    case 'new-year':
      return { kind: 'year', eyebrow: 'Happy New Year', title: occasion.to.slice(0, 4) }
    case 'sovereignty':
      return { kind: 'line', eyebrow: '23 April 1920', title: 'National Sovereignty and Children’s Day' }
    case 'youth':
      return { kind: 'line', eyebrow: '19 May 1919', title: 'Commemoration of Atatürk, Youth and Sports Day' }
    case 'victory':
      return { kind: 'line', eyebrow: '30 August 1922', title: `Victory Day, ${year - 1922} years on` }
    case 'republic':
      return { kind: 'line', eyebrow: '29 October 1923', title: `${year - 1923} years of the Republic` }
    case 'remembrance':
      return {
        kind: 'line',
        eyebrow: '10 November 1938 · 09:05',
        title: 'In memory of Mustafa Kemal Atatürk',
      }
    default:
      return { kind: 'line', eyebrow: occasion.name, title: 'Eid Mubarak' }
  }
}
