/**
 * Fake data for the design concepts: one evening in a small friend group. Every concept shows
 * the same moment, so they can be compared side by side. No API calls.
 */

export type Person = {
  id: string
  name: string
  color: string
}

export type VoiceState = {
  personId: string
  speaking?: boolean
  muted?: boolean
  deafened?: boolean
  sharing?: boolean
  /** Per-person volume on this device, 0–100. */
  volume: number
}

export type ConceptRoom = {
  id: string
  name: string
  topic: string
  voice: VoiceState[]
  unread?: number
}

export type ChatMessage = {
  id: string
  personId: string
  time: string
  body: string
}

export const people: Record<string, Person> = {
  mira: { id: 'mira', name: 'Mira', color: '#f59e0b' },
  deniz: { id: 'deniz', name: 'Deniz', color: '#f43f5e' },
  emre: { id: 'emre', name: 'Emre', color: '#6366f1' },
  elif: { id: 'elif', name: 'Elif', color: '#14b8a6' },
  can: { id: 'can', name: 'Can', color: '#0ea5e9' },
  zeynep: { id: 'zeynep', name: 'Zeynep', color: '#a855f7' },
  selin: { id: 'selin', name: 'Selin', color: '#84cc16' },
  arda: { id: 'arda', name: 'Arda', color: '#ec4899' },
}

export const me = people.mira as Person

export const group = { name: 'Akşam Ekibi', members: Object.keys(people).length }

export const rooms: ConceptRoom[] = [
  {
    id: 'oyun',
    name: 'Oyun gecesi',
    topic: 'Neon Kervan, best of three',
    voice: [
      { personId: 'deniz', speaking: true, volume: 82 },
      { personId: 'emre', sharing: true, volume: 100 },
      { personId: 'elif', volume: 64 },
      { personId: 'mira', muted: false, volume: 100 },
    ],
  },
  {
    id: 'lounge',
    name: 'Lounge',
    topic: 'Takılmaca',
    voice: [
      { personId: 'can', volume: 100 },
      { personId: 'zeynep', muted: true, volume: 100 },
    ],
    unread: 3,
  },
  {
    id: 'ders',
    name: 'Ders',
    topic: 'Final haftası, sessiz çalışma',
    voice: [{ personId: 'selin', muted: true, volume: 100 }],
  },
  { id: 'film', name: 'Film', topic: 'Cuma 22:00', voice: [] },
]

export const activeRoom = rooms[0] as ConceptRoom

export const stream = {
  personId: 'emre',
  title: 'Neon Kervan',
  detail: 'Lap 2 of 3',
  since: '21:06',
}

export const messages: ChatMessage[] = [
  { id: 'm0', personId: 'selin', time: '18:40', body: 'bu akşam ben Ders’teyim, final var 📚' },
  { id: 'm0b', personId: 'arda', time: '19:12', body: 'cuma Film odasında Dune var, unutmayın' },
  { id: 'm1', personId: 'elif', time: '21:02', body: 'kim geliyor bu akşam?' },
  { id: 'm2', personId: 'can', time: '21:03', body: 'ben 10 dk sonra, yemekteyim' },
  { id: 'm3', personId: 'emre', time: '21:06', body: 'ekranı açtım, Neon Kervan 🏜️' },
  { id: 'm4', personId: 'deniz', time: '21:14', body: 'Emre şu son virajı nasıl aldın ya 😂' },
  { id: 'm5', personId: 'emre', time: '21:15', body: 'drift, sağ shift. basılı tut' },
  { id: 'm6', personId: 'mira', time: '21:15', body: 'bir el daha, sonra Lounge’a geçelim mi?' },
  { id: 'm7', personId: 'elif', time: '21:16', body: 'skor: Emre 2, Deniz 1, ben hâlâ çölde kayıbım' },
  { id: 'm8', personId: 'deniz', time: '21:17', body: 'son tur, herkes hazır mı' },
]

export function person(id: string): Person {
  return people[id] ?? { id, name: 'Someone', color: '#52525b' }
}

export function initial(name: string) {
  return [...name.trim()].slice(0, 1).join('').toLocaleUpperCase('tr')
}
