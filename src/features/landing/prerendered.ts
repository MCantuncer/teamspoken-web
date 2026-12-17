import type { ComponentType } from 'react'

let landing: ComponentType | null = null

/**
 * The landing page's component, once loaded for a page that came pre-rendered (see
 * `scripts/prerender.mjs`); otherwise null. While the app asks who is logged in, it keeps showing
 * the landing page instead of a loading line, so the visitor sees no flash.
 */
export const prerenderedLanding = () => landing

/**
 * Loads the landing page's code first when the server sent it pre-rendered, so the app's first
 * render draws the same page over it. Never throws: on a failed load the app starts as usual.
 */
export async function loadPrerenderedLanding(root: HTMLElement) {
  if (!root.hasAttribute('data-prerendered')) return
  try {
    landing = (await import('./LandingPage')).LandingPage
  } catch {
    landing = null
  }
}
