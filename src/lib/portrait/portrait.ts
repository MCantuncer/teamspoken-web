import { createAvatar } from '@dicebear/core'
import * as lorelei from '@dicebear/lorelei'

/**
 * Portraits: DiceBear's "Lorelei" style (design CC0 1.0 by Lisa Wischofsky, see AVATARS.md),
 * drawn locally. The user's id seeds the face, so a person looks the same on every device and
 * load; their API colour gives only the soft hue behind their own portrait.
 */

/** Natural skin tones and hair colours; the seed picks one of each. */
const SKIN = ['f6d6c0', 'f2c9a5', 'e2b48f', 'c98e65', 'b97a56', '8d5a3c', '6b4430']
const HAIR = ['111111', '1f1612', '2a2a2a', '3b2219', '5a3a22', '8a5a35', 'c99a5b', 'b55239']

export type Portrait = { src: string; background: string }

const cache = new Map<string, Portrait>()

/** The hue (0–360) of a `#rrggbb` colour; 220 when it cannot be read. */
export function hueOf(hex: string): number {
  const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!match) return 220
  const [r, g, b] = [match[1], match[2], match[3]].map((part) => Number.parseInt(part ?? '0', 16) / 255) as [
    number,
    number,
    number,
  ]
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  if (d === 0) return 220
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return Math.round((h * 60 + 360) % 360)
}

export function portrait(userId: string, color = ''): Portrait {
  const key = `${userId}:${color}`
  const hit = cache.get(key)
  if (hit) return hit
  const src = createAvatar(lorelei, {
    seed: userId,
    skinColor: SKIN,
    hairColor: HAIR,
    // Friendly, quiet faces: smiles only, level brows, nothing worn, so the set reads as one cast.
    mouth: ['happy01', 'happy02', 'happy03', 'happy05', 'happy07', 'happy09', 'happy10', 'happy13'],
    eyebrows: ['variant01', 'variant02', 'variant05', 'variant08'],
    glassesProbability: 0,
    beardProbability: 0,
    earringsProbability: 0,
    frecklesProbability: 0,
    hairAccessoriesProbability: 0,
  }).toDataUri()
  const entry = { src, background: `hsl(${hueOf(color)} 38% 80%)` }
  cache.set(key, entry)
  return entry
}
