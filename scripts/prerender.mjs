// Writes dist/landing.html: the landing page as real HTML, with its own title, description,
// canonical address and structured data. The web server sends it for `/` to visitors with no
// session cookie (see the Caddyfile), so search engines and AI assistants that do not run
// JavaScript (ChatGPT's, Claude's and Perplexity's crawlers) read what Speik is. The app's code
// then takes the page over (src/features/landing/prerendered.ts).
//
// Runs after `vite build` (see `build` in package.json): renders src/features/landing/prerender.tsx
// with a server build of the same config, so images and video point at the same hashed files.
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'

const ROOT = new URL('../', import.meta.url).pathname
const DIST = `${ROOT}dist/`
const SSR_OUT = `${ROOT}node_modules/.prerender/`

const TITLE = 'Speik: Full HD screen share and clear voice in your browser'
const DESCRIPTION =
  'Share your screen in 1080p60 and talk with voice that stays clear, thanks to on-device AI noise filtering. Runs in your browser, no download. Free to start.'

await build({
  root: ROOT,
  logLevel: 'warn',
  build: {
    ssr: 'src/features/landing/prerender.tsx',
    outDir: SSR_OUT,
    emptyOutDir: true,
    // Built assets are already in dist/ from the browser build, under the same names.
    copyPublicDir: false,
  },
})
const { render } = await import(pathToFileURL(`${SSR_OUT}prerender.js`).href)
const body = render()

// The landing page's own chunk and sheet, from the browser build, so it shows styled at once and
// its code is fetched alongside the app's.
const manifest = JSON.parse(readFileSync(`${DIST}.vite/manifest.json`, 'utf8'))
const chunk = manifest['src/features/landing/LandingPage.tsx']
if (!chunk) throw new Error('prerender: the landing page chunk is missing from the build manifest')
const links = [
  ...(chunk.css ?? []).map((file) => `<link rel="stylesheet" href="/${file}" />`),
  `<link rel="modulepreload" href="/${chunk.file}" />`,
]

const escapeHtml = (text) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

// What the page is about, for search engines: who makes it and what it is. The address is filled
// in by the web server (Caddy template), so a staging copy names itself.
const structured = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': 'https://{{.Host}}/#organization',
      name: 'Speik',
      url: 'https://{{.Host}}/',
    },
    {
      '@type': 'WebApplication',
      name: 'Speik',
      url: 'https://{{.Host}}/',
      description: DESCRIPTION,
      applicationCategory: 'CommunicationApplication',
      operatingSystem: 'Web browser',
      publisher: { '@id': 'https://{{.Host}}/#organization' },
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    },
  ],
}

const head = `<!-- share -->
    <meta name="description" content="${escapeHtml(DESCRIPTION)}" />
    <link rel="canonical" href="https://{{.Host}}/" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Speik" />
    <meta property="og:url" content="https://{{.Host}}/" />
    <meta property="og:title" content="${escapeHtml(TITLE)}" />
    <meta property="og:description" content="${escapeHtml(DESCRIPTION)}" />
    <meta property="og:image" content="https://{{.Host}}/api/cards/home.jpg" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Speik" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${JSON.stringify(structured)}</script>
    ${links.join('\n    ')}
    <!-- /share -->`

const shell = readFileSync(`${DIST}index.html`, 'utf8')
const swap = (html, from, to) => {
  if (!from.test(html)) throw new Error(`prerender: ${from} not found in dist/index.html`)
  return html.replace(from, () => to)
}
let page = swap(shell, /<title>[^<]*<\/title>/, `<title>${escapeHtml(TITLE)}</title>`)
page = swap(page, /<!-- share -->[\s\S]*<!-- \/share -->/, head)
page = swap(page, /<div id="root"><\/div>/, `<div id="root" data-prerendered>${body}</div>`)
// Caddy reads the page as a template: nothing the page renders may look like one.
if (body.includes('{{')) throw new Error('prerender: the landing page contains "{{", which Caddy would read')
writeFileSync(`${DIST}landing.html`, page)

rmSync(SSR_OUT, { recursive: true, force: true })
rmSync(`${DIST}.vite`, { recursive: true, force: true })
console.log(`Pre-rendered the landing page: dist/landing.html, ${Math.round(page.length / 1024)} KB`)
