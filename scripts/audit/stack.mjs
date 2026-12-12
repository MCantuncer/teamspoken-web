// Starts a throwaway TeamSpoken stack for the layout audit: the API on a fresh SQLite file under
// the OS temp folder, and this app's production build (`vite preview`) proxying to it. Both stop with the script.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')

function waitFor(child, pattern, label, timeout = 60_000) {
  return new Promise((resolvePromise, reject) => {
    let output = ''
    const timer = setTimeout(
      () => reject(new Error(`${label} did not start:\n${output.slice(-2000)}`)),
      timeout,
    )
    const onData = (chunk) => {
      output += chunk.toString()
      const match = pattern.exec(output)
      if (match) {
        clearTimeout(timer)
        resolvePromise(match)
      }
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    child.on('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`${label} exited with ${code}:\n${output.slice(-2000)}`))
    })
  })
}

/**
 * `TEAMSPOKEN_API_DIR` (default `../teamspoken-api`) is the API checkout. Ports default to 3100
 * and 5180 so the audit runs beside a normal `pnpm dev`.
 */
export async function startStack({
  apiDir = process.env.TEAMSPOKEN_API_DIR ?? resolve(root, '../teamspoken-api'),
  apiPort = Number(process.env.AUDIT_API_PORT ?? 3100),
  webPort = Number(process.env.AUDIT_WEB_PORT ?? 5180),
} = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), 'teamspoken-audit-'))
  const web = `http://localhost:${webPort}`
  const apiOrigin = `http://localhost:${apiPort}`
  const children = []
  const stop = () => {
    for (const child of children) child.kill('SIGTERM')
    rmSync(dataDir, { recursive: true, force: true })
  }

  try {
    const api = spawn(process.execPath, ['src/server.ts'], {
      cwd: apiDir,
      env: {
        ...process.env,
        PORT: String(apiPort),
        HOST: '127.0.0.1',
        DATABASE_PATH: join(dataDir, 'audit.db'),
        PUBLIC_URL: web,
        LIVEKIT_URL: 'ws://127.0.0.1:9', // nothing listens: the demo call never dials it
        LIVEKIT_API_KEY: 'devkey',
        LIVEKIT_API_SECRET: 'secret',
        COOKIE_SECURE: 'false',
        LOG_LEVEL: 'info',
        // Images and voice messages, kept in the API's memory for the run.
        FILES_STORE: 'memory',
        // Every seeded account is minutes old: no new-account limits, so seeding is not slowed.
        NEW_ACCOUNT_HOURS: '0',
      },
    })
    children.push(api)
    // With no RESEND_API_KEY the API writes each email to its log, one JSON line per email.
    let apiLog = ''
    api.stdout.on('data', (chunk) => (apiLog += chunk))
    /** The token of the last "confirm your email" link mailed to `to`, waiting for it a moment. */
    const emailToken = async (to) => {
      for (let tries = 0; tries < 50; tries++) {
        const line = apiLog
          .split('\n')
          .findLast((each) => each.includes(`"to":"${to}"`) && each.includes('/verify-email/'))
        const token = line && /\/verify-email\/([A-Za-z0-9_-]+)/.exec(line)?.[1]
        if (token) return token
        await new Promise((done) => setTimeout(done, 100))
      }
      throw new Error(`no confirmation email for ${to}`)
    }
    const [, invitePath] = await waitFor(api, /Owner invite[^"]*?(\/invite\/[A-Za-z0-9_-]+)/, 'API')

    // The production build, served by `vite preview` (same proxy as the dev server): it is what
    // ships, and each fresh browser context loads it far faster than the dev server's modules.
    // Built in demo mode, the one difference from what ships: the call is played by
    // src/dev/demoCall.ts, so the screens of a call can be checked without a media server.
    const vite = resolve(root, 'node_modules/vite/bin/vite.js')
    const outDir = join(dataDir, 'dist')
    const build = spawn(
      process.execPath,
      [vite, 'build', '--mode', 'demo', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'warn'],
      {
        cwd: root,
      },
    )
    children.push(build)
    await new Promise((done, fail) => {
      let output = ''
      build.stdout.on('data', (chunk) => (output += chunk))
      build.stderr.on('data', (chunk) => (output += chunk))
      build.on('exit', (code) => (code === 0 ? done() : fail(new Error(`vite build failed:\n${output}`))))
    })
    const preview = spawn(
      process.execPath,
      [vite, 'preview', '--outDir', outDir, '--port', String(webPort), '--strictPort'],
      { cwd: root, env: { ...process.env, TEAMSPOKEN_API: apiOrigin } },
    )
    children.push(preview)
    await waitFor(preview, /Local:/, 'Vite preview')

    return {
      web,
      api: `${apiOrigin}/api`,
      ownerInviteCode: invitePath.split('/').pop(),
      webhook: { key: 'devkey', secret: 'secret' },
      emailToken,
      stop,
    }
  } catch (error) {
    stop()
    throw error
  }
}
