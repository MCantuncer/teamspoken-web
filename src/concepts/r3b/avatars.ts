import { lorelei } from '@dicebear/collection'
import { createAvatar } from '@dicebear/core'

/**
 * Faces for the mock people: DiceBear's "Lorelei" style (CC0 1.0, Lisa Wischofsky; see
 * AVATARS.md). Every option is pinned per person, so a face never changes between renders or
 * builds, and each person's soft hue lives only in their avatar's background.
 */

type Look = {
  hair: string
  hairColor: string
  skin: string
  /** The person's own hue: the avatar's background, and nowhere else. */
  bg: string
  mouth: string
  eyes: string
  beard?: boolean
  glasses?: boolean
}

const looks: Record<string, Look> = {
  Maya: {
    hair: 'variant19',
    hairColor: '2b1d17',
    skin: 'c48a66',
    bg: 'c9a3b2',
    mouth: 'happy04',
    eyes: 'variant12',
  },
  Leo: {
    hair: 'variant06',
    hairColor: '1c1714',
    skin: 'efc6a6',
    bg: 'a3b4cf',
    mouth: 'happy01',
    eyes: 'variant05',
    glasses: true,
  },
  Sam: {
    hair: 'variant12',
    hairColor: '7a3f22',
    skin: 'f2d0b8',
    bg: 'adc2aa',
    mouth: 'happy02',
    eyes: 'variant09',
    beard: true,
  },
  Alex: {
    hair: 'variant30',
    hairColor: '2a201b',
    skin: 'a8704f',
    bg: 'cfbd9f',
    mouth: 'happy01',
    eyes: 'variant03',
  },
  Priya: {
    hair: 'variant40',
    hairColor: '151112',
    skin: 'b07a55',
    bg: 'b6aacf',
    mouth: 'happy05',
    eyes: 'variant18',
  },
  Jonas: {
    hair: 'variant03',
    hairColor: 'b8925c',
    skin: 'f3d3bc',
    bg: 'a7bfc8',
    mouth: 'happy10',
    eyes: 'variant07',
    glasses: true,
  },
  Kai: {
    hair: 'variant27',
    hairColor: '141010',
    skin: '7c4c33',
    bg: 'c4bd9c',
    mouth: 'happy03',
    eyes: 'variant01',
  },
  Nora: {
    hair: 'variant45',
    hairColor: 'a2462a',
    skin: 'f4d6c2',
    bg: 'd4b09d',
    mouth: 'happy09',
    eyes: 'variant21',
  },
}

const cache = new Map<string, string>()

/** A data URL of the person's face, or undefined for someone with no pinned look. */
export function avatarSrc(name: string): string | undefined {
  const hit = cache.get(name)
  if (hit) return hit
  const look = looks[name]
  if (!look) return undefined
  const uri = createAvatar(lorelei, {
    seed: name,
    hair: [look.hair as 'variant01'],
    hairColor: [look.hairColor],
    skinColor: [look.skin],
    backgroundColor: [look.bg],
    mouth: [look.mouth as 'happy01'],
    eyes: [look.eyes as 'variant01'],
    beardProbability: look.beard ? 100 : 0,
    glassesProbability: look.glasses ? 100 : 0,
    earringsProbability: 0,
    frecklesProbability: 0,
    hairAccessoriesProbability: 0,
  }).toDataUri()
  cache.set(name, uri)
  return uri
}
