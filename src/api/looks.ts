import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useCallback, useSyncExternalStore } from 'react'
import type { Member, User } from './types'

/** How a person is shown: their photo, or (null) their Aurora tile lit by `seed`. */
export type Look = { photo: string | null; seed: number }

const NONE: Look = { photo: null, seed: 0 }

/** Queries that carry people: me, and each channel's members. */
const carriesPeople = (key: readonly unknown[]) => key[0] === 'me' || key[0] === 'members'

type Index = { dirty: boolean; looks: Map<string, Look> }
const indexes = new WeakMap<QueryClient, Index>()

function indexOf(client: QueryClient): Index {
  let index = indexes.get(client)
  if (!index) {
    index = { dirty: true, looks: new Map() }
    indexes.set(client, index)
    const own = index
    client.getQueryCache().subscribe((event) => {
      if (carriesPeople(event.query.queryKey)) own.dirty = true
    })
  }
  if (index.dirty) {
    const looks = new Map<string, Look>()
    const add = (user: User) => {
      const known = looks.get(user.id)
      const look = { photo: user.avatarUrl ?? null, seed: user.avatarSeed ?? 0 }
      // Equal looks share one object, so the snapshot below stays stable between renders.
      if (!known || known.photo !== look.photo || known.seed !== look.seed) looks.set(user.id, look)
    }
    for (const [, members] of client.getQueriesData<Member[]>({ queryKey: ['members'] }))
      members?.forEach(add)
    const me = client.getQueryData<User | null>(['me'])
    if (me) add(me)
    // Keep the old objects where nothing changed: components holding them do not render again.
    for (const [id, look] of looks) {
      const old = index.looks.get(id)
      if (old && old.photo === look.photo && old.seed === look.seed) looks.set(id, old)
    }
    index.looks = looks
    index.dirty = false
  }
  return index
}

/**
 * A person's look, from whatever the app already knows about them (my account, the members of my
 * channels). Follows uploads, removals and Shuffle as they arrive. Unknown people get the tile
 * drawn from their id.
 */
export function useLook(userId: string): Look {
  const client = useQueryClient()
  const subscribe = useCallback((changed: () => void) => client.getQueryCache().subscribe(changed), [client])
  const read = useCallback(() => indexOf(client).looks.get(userId) ?? NONE, [client, userId])
  return useSyncExternalStore(subscribe, read, read)
}
