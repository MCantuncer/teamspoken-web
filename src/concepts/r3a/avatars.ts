import { lorelei } from '@dicebear/collection'
import { createAvatar } from '@dicebear/core'

/**
 * Portraits for the mock people: DiceBear's "Lorelei" style (design CC0 1.0 by Lisa Wischofsky,
 * see AVATARS.md). Each person has a fixed seed, skin and hair colour, so they look the same on
 * every load and in every frame, and a soft hue used only behind their own portrait.
 */

type Look = { seed: string; skin: string; hair: string; hue: number }

const looks: Record<string, Look> = {
  maya: { seed: 'Maya9', skin: 'f2c9a5', hair: '3b2219', hue: 350 },
  leo: { seed: 'Leo1', skin: 'c98e65', hair: '1f1612', hue: 215 },
  sam: { seed: 'Sam7', skin: '8d5a3c', hair: '111111', hue: 140 },
  alex: { seed: 'Alex0', skin: 'f6d6c0', hair: '8a5a35', hue: 38 },
  priya: { seed: 'Priya1', skin: 'b97a56', hair: '1a1210', hue: 275 },
  jonas: { seed: 'Jonas2', skin: 'f4d8c4', hair: 'c99a5b', hue: 185 },
  kai: { seed: 'Kai3', skin: 'e2b48f', hair: '2a2a2a', hue: 20 },
}

const cache = new Map<string, { src: string; background: string }>()

export function portrait(id: string): { src: string; background: string } {
  const hit = cache.get(id)
  if (hit) return hit
  const look = looks[id] ?? { seed: id, skin: 'e2b48f', hair: '2a2a2a', hue: 220 }
  const src = createAvatar(lorelei, {
    seed: look.seed,
    skinColor: [look.skin],
    hairColor: [look.hair],
    // Friendly, quiet faces: smiles only, level brows, nothing worn.
    mouth: ['happy01', 'happy02', 'happy03', 'happy05', 'happy07', 'happy09', 'happy10', 'happy13'],
    eyebrows: ['variant01', 'variant02', 'variant05', 'variant08'],
    glassesProbability: 0,
    beardProbability: 0,
    earringsProbability: 0,
    frecklesProbability: 0,
    hairAccessoriesProbability: 0,
  }).toDataUri()
  const entry = { src, background: `hsl(${look.hue} 38% 80%)` }
  cache.set(id, entry)
  return entry
}
