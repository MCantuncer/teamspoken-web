// Writes .zst, .br and .gz copies next to each built file that compresses well, so Caddy serves
// them as they are (`file_server { precompressed }` in the Caddyfile) instead of compressing on
// every request. Smaller too: Brotli and zstd at high levels beat on-the-fly compression by
// about 15 to 20 percent. Then prints what a first visit downloads, against a budget.
//
// Runs after `vite build` (see `build` in package.json). Needs Node 22.15 or newer for zstd.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompressSync, constants, gzipSync, zstdCompressSync } from 'node:zlib'

const DIST = new URL('../dist/', import.meta.url).pathname
/** Text and WebAssembly compress well; fonts, images and the .tar.gz model already are. */
const COMPRESSIBLE = /\.(js|mjs|css|html|svg|json|wasm|txt)$/
const MIN_BYTES = 1024
/** Brotli's top level is slow on the 14 MB noise engine; a step below is nearly as small. */
const BIG = 1024 * 1024
/** What the first screen may cost, compressed. A warning, not a failure: see the README. */
const FIRST_LOAD_BUDGET_KB = 360

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  )

let written = 0
for (const file of files(DIST)) {
  if (!COMPRESSIBLE.test(file) || statSync(file).size < MIN_BYTES) continue
  const raw = readFileSync(file)
  const big = raw.length > BIG
  const isText = !file.endsWith('.wasm')
  writeFileSync(
    `${file}.br`,
    brotliCompressSync(raw, {
      params: {
        [constants.BROTLI_PARAM_QUALITY]: big ? 9 : 11,
        [constants.BROTLI_PARAM_MODE]: isText ? constants.BROTLI_MODE_TEXT : constants.BROTLI_MODE_GENERIC,
        [constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
      },
    }),
  )
  writeFileSync(`${file}.zst`, zstdCompressSync(raw, { params: { [constants.ZSTD_c_compressionLevel]: 19 } }))
  writeFileSync(`${file}.gz`, gzipSync(raw, { level: 9 }))
  written++
}

// The first visit: index.html, its entry script, the chunks it preloads and its styles.
const html = readFileSync(join(DIST, 'index.html'), 'utf8')
const firstLoad = [
  'index.html',
  ...[...html.matchAll(/(?:src|href)="\/([^"]+\.(?:js|css))"/g)].map((m) => m[1]),
]
const size = (path) => {
  const full = join(DIST, path)
  try {
    return statSync(`${full}.br`).size
  } catch {
    return statSync(full).size
  }
}
const total = firstLoad.reduce((sum, path) => sum + size(path), 0) / 1024

console.log(`Precompressed ${written} files (zstd, Brotli, gzip).`)
console.log(`First visit downloads ${total.toFixed(0)} KB (Brotli), budget ${FIRST_LOAD_BUDGET_KB} KB:`)
for (const path of firstLoad) console.log(`  ${(size(path) / 1024).toFixed(1).padStart(6)} KB  ${path}`)
if (total > FIRST_LOAD_BUDGET_KB) {
  console.warn(`Warning: the first visit is over budget by ${(total - FIRST_LOAD_BUDGET_KB).toFixed(0)} KB.`)
}
