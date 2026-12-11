import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { noiseSuppressionAudioWorkletVitePlugin } from '@workadventure/noise-suppression/vite'
import { defineConfig } from 'vite'

const api = process.env.TEAMSPOKEN_API ?? 'http://localhost:3000'

export default defineConfig(({ mode }) => ({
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
