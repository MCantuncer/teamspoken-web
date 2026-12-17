import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { LandingPage } from './LandingPage'

/**
 * The landing page as plain HTML, for `scripts/prerender.mjs`. Search engines and AI assistants
 * that do not run JavaScript (ChatGPT's, Claude's and Perplexity's crawlers among them) read this;
 * people see it before the app's code has loaded, and the app then takes the page over.
 */
export function render(): string {
  return renderToString(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>,
  )
}
