/**
 * The app's themes. A theme is small on purpose: the one accent (the key action, the speaking
 * ring, unread dots, focus), the colours of the action button's ring, a faint light at the top of
 * the canvas and, for some, a fine line motif under it. Panels take a few parts in a hundred of the
 * theme's deep colour (useApplyTheme), too little to move any contrast; text and the danger red
 * never change.
 */

export type MotifId = 'stars' | 'crescent' | 'lattice'

export type Theme = {
  id: ThemeId
  /** Everyday themes are for any day; a day theme belongs to a special day, and is offered on it. */
  group: 'everyday' | 'day'
  /** Its name in Settings. */
  name: string
  /** What it is for, under the name in Settings. */
  detail: string
  /** A day theme's words on its tile in Settings: the day it is for, not its colour's name. */
  tile?: string
  /** The accent, as `#rrggbb` (the kit's canvas-drawn controls need a plain colour). */
  accent: string
  /** The ring's colours, the accent from deep to pale: the back of its wake to its front. */
  ring: readonly [string, string, string, string]
  /** Two faint lights at the top of the canvas, under the room's own wash. */
  glow: { left: string; right: string } | null
  motif: MotifId | null
}

export const THEME_IDS = [
  'mint',
  'glacier',
  'orchid',
  'ember',
  'midnight',
  'crimson',
  'saffron',
  'graphite',
] as const
export type ThemeId = (typeof THEME_IDS)[number]

export const isThemeId = (value: unknown): value is ThemeId =>
  typeof value === 'string' && (THEME_IDS as readonly string[]).includes(value)

const none = 'rgb(11 11 12 / 0)'

export const THEMES: Record<ThemeId, Theme> = {
  mint: {
    id: 'mint',
    group: 'everyday',
    name: 'Mint',
    detail: 'Fresh and clear, the one Speik starts with',
    accent: '#4FE3C1',
    ring: ['#0B5C4D', '#19B895', '#4FE3C1', '#D9FFF5'],
    glow: { left: 'hsl(166 72% 52% / 0.08)', right: 'hsl(192 64% 58% / 0.05)' },
    motif: null,
  },
  glacier: {
    id: 'glacier',
    group: 'everyday',
    name: 'Glacier',
    detail: 'Cool blue, like light through ice',
    accent: '#7CC6FF',
    ring: ['#0C3A66', '#2F8FE0', '#7CC6FF', '#E6F4FF'],
    glow: { left: 'hsl(208 88% 60% / 0.10)', right: 'hsl(186 70% 58% / 0.06)' },
    motif: null,
  },
  orchid: {
    id: 'orchid',
    group: 'everyday',
    name: 'Orchid',
    detail: 'Soft violet, for late hours',
    accent: '#D3A6FF',
    ring: ['#3F1A6B', '#9B5DE5', '#D3A6FF', '#F6ECFF'],
    glow: { left: 'hsl(272 80% 66% / 0.10)', right: 'hsl(318 62% 62% / 0.06)' },
    motif: null,
  },
  ember: {
    id: 'ember',
    group: 'everyday',
    name: 'Ember',
    detail: 'Warm orange, like a fire nearby',
    accent: '#FF9F6E',
    ring: ['#6B2408', '#E0652A', '#FF9F6E', '#FFEDE2'],
    glow: { left: 'hsl(20 92% 60% / 0.10)', right: 'hsl(44 80% 60% / 0.05)' },
    motif: null,
  },
  midnight: {
    id: 'midnight',
    group: 'day',
    name: 'Midnight',
    detail: 'New Year',
    tile: 'New Year',
    accent: '#C3CEFF',
    ring: ['#1B2462', '#4F63D2', '#C3CEFF', '#F3F5FF'],
    glow: { left: 'hsl(232 72% 64% / 0.11)', right: 'hsl(268 58% 64% / 0.08)' },
    motif: 'stars',
  },
  crimson: {
    id: 'crimson',
    group: 'day',
    name: 'Crimson',
    detail: 'National days',
    tile: 'National days',
    accent: '#F25563',
    ring: ['#5E0B16', '#C4232F', '#F25563', '#FFE3E6'],
    glow: { left: 'hsl(355 82% 56% / 0.11)', right: 'hsl(14 40% 88% / 0.04)' },
    motif: 'crescent',
  },
  saffron: {
    id: 'saffron',
    group: 'day',
    name: 'Saffron',
    detail: 'Ramadan Feast and Feast of Sacrifice',
    tile: 'Bayram',
    accent: '#F1C36D',
    ring: ['#583608', '#C3862A', '#F1C36D', '#FFF2D8'],
    glow: { left: 'hsl(38 86% 60% / 0.10)', right: 'hsl(162 58% 46% / 0.06)' },
    motif: 'lattice',
  },
  graphite: {
    id: 'graphite',
    group: 'day',
    name: 'Graphite',
    detail: 'November 10',
    tile: '10 November',
    accent: '#D4D4D8',
    ring: ['#2A2A2E', '#6E6E76', '#D4D4D8', '#F6F6F7'],
    glow: null,
    motif: null,
  },
}

export const glowOf = (theme: Theme) => theme.glow ?? { left: none, right: none }

/**
 * A surface with a few parts in a hundred of the theme's deep colour mixed in, as a plain `rgb()`.
 * Used for the panels, and for a theme's small preview in Settings.
 */
export const tintOf = (theme: Theme) => {
  const deep = [1, 3, 5].map((i) => Number.parseInt(theme.ring[1].slice(i, i + 2), 16))
  return (base: readonly [number, number, number], parts: number, alpha = 1) => {
    const [r, g, b] = base.map((v, i) => Math.round(v + ((deep[i] - v) * parts) / 100))
    return alpha === 1 ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${alpha})`
  }
}
