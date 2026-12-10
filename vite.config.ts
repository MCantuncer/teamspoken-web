import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { noiseSuppressionAudioWorkletVitePlugin } from '@workadventure/noise-suppression/vite'
import { createLogger, defineConfig } from 'vite'

const api = process.env.TEAMSPOKEN_API ?? 'http://localhost:3000'

/**
 * The dev terminal, without the noise of tabs going away. The API's event socket runs through
 * the proxy below, and a tab that closes or reloads leaves it in the middle of a write. Vite
 * prints that as two errors, each with a stack ("ws proxy socket error: write EPIPE"), although
 * nothing is wrong: the next page opens a new socket. The same goes for the API restarting under
 * open tabs (ECONNRESET). Those lines are dropped and every other error still prints, an API
 * that is not running among them (ECONNREFUSED).
 */
const PEER_GONE = new Set(['EPIPE', 'ECONNRESET'])
const logger = createLogger()
const printError = logger.error
logger.error = (message, options) => {
  const code = (options?.error as { code?: string } | null | undefined)?.code
  if (code && PEER_GONE.has(code) && /ws proxy (socket )?error/.test(message)) return
  printError(message, options)
}

export default defineConfig(({ mode }) => ({
  customLogger: logger,
  // The last one only acts on the dev server: it serves the noise filter's worklet, engine and
  // model as plain files (a build takes them as assets by itself).
  plugins: [react(), tailwindcss(), noiseSuppressionAudioWorkletVitePlugin()],
  // `--mode demo` (pnpm dev:demo): the call is played by src/dev/demoCall.ts, no media server.
  define: { __DEMO_CALL__: mode === 'demo' },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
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
