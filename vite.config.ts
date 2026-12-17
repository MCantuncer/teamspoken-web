import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { noiseSuppressionAudioWorkletVitePlugin } from '@workadventure/noise-suppression/vite'
import { defineConfig, type Plugin } from 'vite'

const api = process.env.TEAMSPOKEN_API ?? 'http://localhost:3000'

/** How Node names the other end of a socket going away. */
const PEER_GONE = new Set(['EPIPE', 'ECONNRESET'])

/**
 * The dev terminal, without the noise of tabs going away. The API's event socket runs through
 * the proxy below, and a tab that closes or reloads leaves it in the middle of a write. Vite
 * prints that as two errors, each with a stack ("ws proxy socket error: write EPIPE"), although
 * nothing is wrong: the next page opens a new socket. The same goes for the API restarting under
 * open tabs (ECONNRESET). Those lines are dropped and every other error still prints, an API
 * that is not running among them (ECONNREFUSED).
 */
const quietLeavingTabs = (): Plugin => ({
  name: 'teamspoken:quiet-leaving-tabs',
  apply: 'serve',
  configResolved({ logger }) {
    const print = logger.error
    logger.error = (message, options) => {
      const code = (options?.error as { code?: string } | null | undefined)?.code
      if (code && PEER_GONE.has(code) && /ws proxy (socket )?error/.test(message)) return
      print(message, options)
    }
  },
})

/**
 * The dev server has no Caddy to fill in the page's address (index.html is a Caddy template for
 * its link preview tags), so the card is linked from this server instead.
 */
const pageAddress = (): Plugin => ({
  name: 'teamspoken:page-address',
  apply: 'serve',
  transformIndexHtml: (html) => html.replaceAll('https://{{.Host}}', ''),
})

export default defineConfig(({ mode }) => ({
  // The last three only act on the dev server. One serves the noise filter's worklet, engine and
  // model as plain files (a build takes them as assets by itself), the others are above.
  plugins: [
    react(),
    tailwindcss(),
    noiseSuppressionAudioWorkletVitePlugin(),
    quietLeavingTabs(),
    pageAddress(),
  ],
  // `--mode demo` (pnpm dev:demo): the call is played by src/dev/demoCall.ts, no media server.
  define: { __DEMO_CALL__: mode === 'demo' },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    // Read by scripts/prerender.mjs to find the landing page's chunk and sheet, then deleted.
    manifest: true,
    // The glass engine (WebGL shaders) and UI SDK are most of the first load; livekit-client
    // and the call UI load on the first join. Split stable vendors out so app updates stay small.
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/ },
            { name: 'glass', test: /(@ui-sdk|components[\\/]liquid-glass)/ },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': { target: api, changeOrigin: true, ws: true },
    },
  },
}))
