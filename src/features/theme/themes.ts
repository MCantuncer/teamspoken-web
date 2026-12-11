/**
 * The app's themes. A theme is small on purpose: the one accent (the key action, the speaking
 * ring, unread dots, focus), the colours of the action button's ring, a faint light at the top of
 * the canvas, for some a fine line motif under it, and one signature piece on the stage. Surfaces, text and the danger red never
 * change, so every screen keeps its contrast whatever the theme.
 */

export type MotifId = 'stars' | 'lattice'
export type TouchId = 'rose' | 'lantern' | 'flag' | 'firework'

export type Theme = {
  id: ThemeId
  /** Its name in Settings. */
  name: string
  /** What it is for, under the name in Settings. */
  detail: string
  /** The accent, as `#rrggbb` (the kit's canvas-drawn controls need a plain colour). */
  accent: string
  /** The ring's colours, the accent from deep to pale: the back of its wake to its front. */
  ring: readonly [string, string, string, string]
  /** Two faint lights at the top of the canvas, under the room's own wash. */
  glow: { left: string; right: string } | null
  motif: MotifId | null
  /** Its one signature piece on the stage (ThemeTouch.tsx). */
  touch: TouchId | null
}

export const THEME_IDS = ['mint', 'midnight', 'crimson', 'saffron', 'graphite'] as const
export type ThemeId = (typeof THEME_IDS)[number]

export const isThemeId = (value: unknown): value is ThemeId =>
  typeof value === 'string' && (THEME_IDS as readonly string[]).includes(value)

const none = 'rgb(11 11 12 / 0)'

export const THEMES: Record<ThemeId, Theme> = {
  mint: {
    id: 'mint',
    name: 'Mint',
    detail: 'The everyday theme',
    accent: '#4FE3C1',
    ring: ['#0B5C4D', '#19B895', '#4FE3C1', '#D9FFF5'],
    glow: null,
    motif: null,
    touch: null,
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight',
    detail: 'New Year',
    accent: '#C3CEFF',
    ring: ['#1B2462', '#4F63D2', '#C3CEFF', '#F3F5FF'],
    glow: { left: 'hsl(232 72% 64% / 0.11)', right: 'hsl(268 58% 64% / 0.08)' },
    motif: 'stars',
    touch: 'firework',
  },
  crimson: {
    id: 'crimson',
    name: 'Crimson',
    detail: 'National days',
    accent: '#F25563',
    ring: ['#5E0B16', '#C4232F', '#F25563', '#FFE3E6'],
    glow: { left: 'hsl(355 82% 56% / 0.11)', right: 'hsl(14 40% 88% / 0.04)' },
    motif: null,
    touch: 'flag',
  },
  saffron: {
    id: 'saffron',
    name: 'Saffron',
    detail: 'Ramadan Feast and Feast of Sacrifice',
    accent: '#F1C36D',
    ring: ['#583608', '#C3862A', '#F1C36D', '#FFF2D8'],
    glow: { left: 'hsl(38 86% 60% / 0.10)', right: 'hsl(162 58% 46% / 0.06)' },
    motif: 'lattice',
    touch: 'lantern',
  },
  graphite: {
    id: 'graphite',
    name: 'Graphite',
    detail: 'November 10',
    accent: '#D4D4D8',
    ring: ['#2A2A2E', '#6E6E76', '#D4D4D8', '#F6F6F7'],
    glow: null,
    motif: null,
    touch: 'rose',
  },
}

export const glowOf = (theme: Theme) => theme.glow ?? { left: none, right: none }
