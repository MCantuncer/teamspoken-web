#!/usr/bin/env node
// Layout audit: starts a throwaway API + Vite, seeds the brief's scenario through the API, opens
// every screen and state at 1440×900, 1280×720, 1920×1080 and 390×844, and checks measurable
// layout rules (see scripts/audit/measure.mjs). Exits 1 when a rule is broken.
//
//   pnpm audit:layout                       # check everything
//   pnpm audit:layout --shots <dir>         # also write the @2x app screenshots (01–15) to <dir>
//   pnpm audit:layout --only room --viewport 1440x900
//   pnpm audit:layout --only 'image|voice'       # screens whose name has either word
//
// Needs Playwright (resolved from this project, then NODE_PATH, then /opt/node-tools/node_modules)
// and the API checkout beside this one (or TEAMSPOKEN_API_DIR).
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { focusRingProblem, headerLines, measurePage } from './audit/measure.mjs'
import { seed, voiceEvent } from './audit/seed.mjs'
import { startStack } from './audit/stack.mjs'

function loadPlaywright() {
  const require = createRequire(import.meta.url)
  const places = [
    import.meta.url,
    ...(process.env.NODE_PATH ?? '')
      .split(':')
      .filter(Boolean)
      .map((dir) => join(dir, 'noop.js')),
    '/opt/node-tools/node_modules/noop.js',
  ]
  for (const place of places) {
    try {
      return (place === import.meta.url ? require : createRequire(place))('playwright')
    } catch {}
  }
  throw new Error('Playwright not found. Install it, or set NODE_PATH to a node_modules that has it.')
}

const args = process.argv.slice(2)
const option = (name) => {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : undefined
}
const shotsDir = option('--shots') ? resolve(option('--shots')) : null
/** Every screen, at 2x, for reviewing by eye. */
const galleryDir = option('--gallery') ? resolve(option('--gallery')) : null
const only = option('--only')
const onlyViewports = option('--viewport')?.split(',')
const verbose = args.includes('--verbose')

const SCALE = [0, 4, 8, 12, 16, 24, 32, 48]
const RULES = { scale: SCALE, minInset: 8, minTarget: 32 }
/** The level's number in a volume capsule: where the pointer rests while the stream's is measured. */
const STREAM_VOLUME_NUMBER = '[role=dialog] output'
const VIEWPORTS = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1280x720', width: 1280, height: 720 },
  { name: '1920x1080', width: 1920, height: 1080 },
  // A phone as Safari and Chrome on one are: touch, and a layout viewport that grows with the page.
  { name: '390x844', width: 390, height: 844, phone: true, mobile: true },
]

const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

/** Lets motion settle (enter animations are 240–300 ms; the dialog spring 600 ms). */
async function settle(page, ms = 700) {
  await page.evaluate(() => document.fonts.ready)
  await sleep(ms)
}

async function rest(page) {
  await page.mouse.move(1, 1)
}

/**
 * An action button's glass swells when its action lands and lets go a few seconds later, later
 * still on a slow machine. Until then it is drawn wider than it is laid out, and what stands
 * beside it measures too close. Waits until every action is over and no glass is swollen.
 */
async function unswollen(page, { quiet = 400, limit = 15000 } = {}) {
  await page.evaluate(
    ({ quiet, limit }) =>
      new Promise((done) => {
        const started = performance.now()
        let calmSince = null
        const busy = () =>
          document.querySelector('button[data-glass-host]:is([data-state=pending], [data-state=success])') !=
            null ||
          [...document.querySelectorAll('[data-glass-host]')].some(
            (host) => host.getBoundingClientRect().width - host.offsetWidth > 0.75,
          )
        const look = () => {
          const now = performance.now()
          if (busy()) calmSince = null
          else calmSince ??= now
          if ((calmSince != null && now - calmSince >= quiet) || now - started >= limit) return done()
          setTimeout(look, 50)
        }
        look()
      }),
    { quiet, limit },
  )
}

/**
 * Runs in the page before the app: the microphones and speakers a Turkish Windows reports to
 * Chrome. Names of any length, the system's own word for "default" and "communications"
 * before the device, and USB ids after it.
 */
const windowsDevices = () => {
  const device = (kind, deviceId, label) => ({ kind, deviceId, label, groupId: kind, toJSON: () => ({}) })
  const devices = [
    device('audioinput', 'default', 'Varsayılan - Microphone (2- fifine Microphone) (3142:a001)'),
    device('audioinput', 'communications', 'İletişim - Microphone (2- fifine Microphone) (3142:a001)'),
    device('audioinput', 'mic-1', 'Microphone (2- fifine Microphone) (3142:a001)'),
    device('audioinput', 'mic-2', 'Microphone Array (Intel® Smart Sound Technology for Digital Microphones)'),
    device('audiooutput', 'default', 'Varsayılan - Headphones (BX4 BT) (Bluetooth)'),
    device('audiooutput', 'communications', 'İletişim - Headphones (BX4 BT) (Bluetooth)'),
    device('audiooutput', 'out-1', 'Headphones (BX4 BT) (Bluetooth)'),
    device('audiooutput', 'out-2', 'Speakers (Realtek(R) Audio)'),
  ]
  navigator.mediaDevices.enumerateDevices = async () => devices
}
/** Opens Settings and gives the dialog's selector. */
async function openSettings(page, phone) {
  if (phone) {
    await page.getByRole('button', { name: /Channels and rooms/ }).click()
    await settle(page, 400)
  }
  // A site admin's portrait opens a menu with Settings in it; anyone else's opens Settings.
  const menu = page.getByRole('button', { name: /profile menu/ })
  if (await menu.count()) {
    await menu.click()
    await page.getByRole('menuitem', { name: 'Settings' }).click()
  } else await page.getByRole('button', { name: /profile and settings/ }).click()
  await settle(page)
  return '[role=dialog]:not([aria-label="Channels and rooms"])'
}

const failures = []
let checked = 0

let lap = Date.now()
function report(screen, viewport, problems) {
  checked++
  const seconds = ((Date.now() - lap) / 1000).toFixed(1)
  lap = Date.now()
  const label = `${screen} @ ${viewport}${verbose ? ` (${seconds} s)` : ''}`
  if (!problems.length) {
    console.log(`  ok    ${label}`)
    return
  }
  console.log(`  FAIL  ${label}`)
  for (const problem of problems) {
    console.log(`        [${problem.rule}] ${problem.where}: ${problem.detail}`)
    failures.push({ screen, viewport, ...problem })
  }
}

/** Every check that runs on a screen; `scope` limits them to a dialog or a menu. */
async function audit(
  page,
  { scope, hover = [], headers = false, focus = true, phone = false, tall = false } = {},
) {
  const problems = await page.evaluate(measurePage, { ...RULES, scope })

  // A phone: nothing runs past the screen's edges (the browser would let the page pan and
  // shrink; a `tall` page, the landing, scrolls down as a web page does), and no field is under 16 px (Safari on iOS zooms in on it and stays zoomed).
  if (phone)
    problems.push(
      ...(await page.evaluate((tall) => {
        const out = []
        const page = document.documentElement
        if (page.scrollWidth > window.innerWidth || (!tall && page.scrollHeight > window.innerHeight))
          out.push({
            rule: 'phone',
            where: 'page',
            detail: `${page.scrollWidth}×${page.scrollHeight}, wider or taller than the ${window.innerWidth}×${window.innerHeight} screen`,
          })
        if (visualViewport && Math.abs(visualViewport.scale - 1) > 0.01)
          out.push({ rule: 'phone', where: 'page', detail: `zoomed to ${visualViewport.scale}` })
        for (const field of document.querySelectorAll('input, textarea, select')) {
          if (!field.getClientRects().length || /^(checkbox|radio|range|color|file|hidden)$/.test(field.type))
            continue
          const size = Number.parseFloat(getComputedStyle(field).fontSize)
          if (size < 16)
            out.push({
              rule: 'phone',
              where: field.getAttribute('aria-label') || field.name || field.type,
              detail: `field text is ${size} px; under 16 px Safari zooms in on it`,
            })
        }
        return out
      }, tall)),
    )

  // Hover states: each row's highlight, measured while the pointer is on it.
  for (const selector of hover) {
    const rows = await page.locator(selector).all()
    for (const row of rows) {
      if (!(await row.isVisible())) continue
      // Near the top left: overlapping calendar cards cover the middle of the ones under them.
      await row.hover({ position: { x: 8, y: 8 } })
      await sleep(180)
      const handle = await row.elementHandle()
      await handle.evaluate((el) => el.setAttribute('data-audit-hovered', ''))
      const found = await page.evaluate(measurePage, {
        ...RULES,
        scope: '[data-audit-hovered]',
        rules: ['inset', 'rows'],
      })
      await handle.evaluate((el) => el.removeAttribute('data-audit-hovered'))
      for (const problem of found) problems.push({ ...problem, detail: `on hover: ${problem.detail}` })
    }
    await rest(page)
  }

  // Header lines: the three columns' titles, the dock's first mark, and the bottom row line up.
  if (headers) {
    const lines = await page.evaluate(headerLines)
    const near = (a, b) => a == null || b == null || Math.abs(a - b) <= 0.75
    const sheet = headers === 'sheet'
    if (sheet) lines.chatTitle = lines.composer = lines.controls = lines.dockLast = null
    if (sheet) lines.panelTops = lines.panelBottoms = []
    if (!near(lines.sidebarTitle, lines.chatTitle))
      problems.push({
        rule: 'align',
        where: 'headers',
        detail: `rooms title at ${lines.sidebarTitle}, chat title at ${lines.chatTitle}`,
      })
    if (!near(lines.sidebarTitle, lines.dockFirst))
      problems.push({
        rule: 'align',
        where: 'headers',
        detail: `rooms title at ${lines.sidebarTitle}, first channel mark at ${lines.dockFirst}`,
      })
    if (!near(lines.composer, lines.dockLast))
      problems.push({
        rule: 'align',
        where: 'bottom row',
        detail: `composer centre at ${lines.composer}, profile button at ${lines.dockLast}`,
      })
    if (!near(lines.composer, lines.controls))
      problems.push({
        rule: 'align',
        where: 'bottom row',
        detail: `composer centre at ${lines.composer}, controls at ${lines.controls}`,
      })
    if (new Set(lines.panelTops).size > 1)
      problems.push({
        rule: 'align',
        where: 'panels',
        detail: `panel tops differ: ${lines.panelTops.join(', ')}`,
      })
    if (new Set(lines.panelBottoms).size > 1)
      problems.push({
        rule: 'align',
        where: 'panels',
        detail: `panel bottoms differ: ${lines.panelBottoms.join(', ')}`,
      })
  }

  // Focus rings: each control focused from the keyboard; its ring must not be cut by a scroller.
  if (focus) {
    await page.keyboard.press('Shift')
    // The check goes into the page as source (a function cannot cross into it as an argument).
    await page.evaluate(`window.__auditRing = ${focusRingProblem}`)
    const found = await page.evaluate(
      ({ scope }) => {
        const ringProblem = window.__auditRing
        const out = []
        const root = document.querySelector(scope ?? 'body')
        if (!root) return out
        const controls = root.querySelectorAll(
          'a[href], button, input, textarea, [role=menuitem], [tabindex="0"]',
        )
        for (const el of controls) {
          const box = el.getBoundingClientRect()
          if (!box.width || !box.height || el.closest('[inert], [aria-hidden=true], [data-glass-toast]'))
            continue
          // Scrolled wholly or partly out of its scroller (a week's early meetings, the last of a
          // long list): focusing it from the keyboard scrolls it into sight first, ring and all.
          const scroller = (() => {
            for (let node = el.parentElement; node; node = node.parentElement) {
              const s = getComputedStyle(node)
              if (
                (/auto|scroll/.test(s.overflowY) && node.scrollHeight > node.clientHeight + 1) ||
                (/auto|scroll/.test(s.overflowX) && node.scrollWidth > node.clientWidth + 1)
              )
                return node
            }
            return null
          })()
          // Sideways too: a map that pans (the workflow graph) has cards past its right edge.
          if (scroller) {
            const view = scroller.getBoundingClientRect()
            if (
              box.top < view.top - 0.5 ||
              box.bottom > view.bottom + 0.5 ||
              box.left < view.left - 0.5 ||
              box.right > view.right + 0.5
            )
              continue
          }
          el.focus({ preventScroll: true })
          if (document.activeElement !== el || !el.matches(':focus-visible')) continue
          const result = ringProblem(el)
          const name = el.getAttribute('aria-label') || el.textContent.trim().slice(0, 30)
          if (result?.cut)
            out.push({
              rule: 'focus',
              where: name,
              detail: `focus ring cut on the ${result.cut} by ${result.by}`,
            })
        }
        document.activeElement?.blur()
        return out
      },
      { scope },
    )
    problems.push(...found)
  }
  return problems
}

async function main() {
  const { chromium } = loadPlaywright()
  console.log('Starting the API and Vite…')
  const stack = await startStack()
  const cleanup = () => stack.stop()
  process.on('SIGINT', () => {
    cleanup()
    process.exit(130)
  })

  try {
    console.log('Seeding…')
    const data = await seed(stack)
    const { alex, sam, jo, robin, jon, maya, noor, friday, weekend, rooms } = data
    // A made-up microphone, so a voice message can be recorded with no device and no prompt.
    const browser = await chromium.launch({
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    })
    const url = (path) => `${stack.web}${path}`

    async function open(viewport, who, path, scale = 1, init) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: scale,
        isMobile: !!viewport.mobile,
        hasTouch: !!viewport.mobile,
        reducedMotion: 'no-preference',
      })
      if (who) await context.addCookies([who.cookieFor(stack.web)])
      // The demo call: people take turns, and no one shares a screen until a screen asks for it.
      await context.addInitScript(() => {
        if (!localStorage.getItem('teamspoken.demo')) localStorage.setItem('teamspoken.demo', 'talk')
      })
      if (init) await context.addInitScript(init)
      const page = await context.newPage()
      page.on('pageerror', (error) => console.log(`        page error: ${error.message}`))
      await page.goto(url(path))
      await page.waitForLoadState('networkidle').catch(() => {})
      await settle(page)
      return { page, context }
    }

    const shoot = async (page, file, options = {}, park = rest) => {
      if (!shotsDir) return
      await park(page)
      await sleep(400)
      mkdirSync(shotsDir, { recursive: true })
      await page.screenshot({ path: join(shotsDir, file), ...options })
      console.log(`        wrote ${file}`)
    }

    const want = (name) => !only || only.split('|').some((part) => name.includes(part))
    const viewports = VIEWPORTS.filter((v) => !onlyViewports || onlyViewports.includes(v.name))
    const roomPath = (channel, room) => `/c/${channel}/r/${room.id}`
    const shotScale = (viewport) =>
      (shotsDir && viewport.name === '1440x900') || (shotsDir && viewport.phone) ? 2 : 1

    /**
     * One screen: open it, set it up, check it, and take its picture at the screenshot size.
     * `pointer` names what the mouse rests on meanwhile, for a popup that goes when the mouse
     * leaves it; otherwise the mouse is out of the way, in the page's corner.
     */
    async function screen(
      name,
      viewport,
      { who, path, setup, check = {}, shot, shotOptions, init, pointer },
    ) {
      if (!want(name)) return
      const park = (page) => (pointer ? page.locator(pointer).first().hover() : rest(page))
      const { page, context } = await open(
        viewport,
        who,
        path,
        galleryDir ? 2 : shot ? shotScale(viewport) : 1,
        init,
      )
      try {
        const found = (await setup?.(page)) ?? undefined
        // A screen in a window of its own (the chat's) hands that window back: it is what is checked.
        const target = found?.page ?? page
        const scope = found?.page ? found.scope : found
        await settle(target, 150)
        await park(target)
        if (shot && (viewport.name === '1440x900' || viewport.phone))
          await shoot(target, shot, shotOptions, park)
        if (galleryDir) {
          await park(target)
          mkdirSync(galleryDir, { recursive: true })
          const slug = name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()
          await target.screenshot({ path: join(galleryDir, `${viewport.name}-${slug}.png`) })
        }
        const problems = await audit(target, { scope, ...check, phone: viewport.phone })
        report(name, viewport.name, problems)
      } catch (error) {
        report(name, viewport.name, [{ rule: 'error', where: name, detail: error.message.split('\n')[0] }])
      } finally {
        await context.close()
      }
    }

    /** Moves the open room's chat into its own window, at `size`, and gives that window's page. */
    async function chatWindow(page, size = { width: 360, height: 640 }) {
      const [view] = await Promise.all([
        page.context().waitForEvent('page', { timeout: 10000 }),
        page.getByRole('button', { name: 'Open chat in its own window' }).click(),
      ])
      view.on('pageerror', (error) => console.log(`        page error: ${error.message}`))
      await view.setViewportSize(size)
      await view.locator('[data-chat-window]').waitFor({ timeout: 10000 })
      await settle(view, 300)
      return view
    }

    const sidebarRows = '[data-panel=rooms] [data-row]'
    const menuItems = '[role=menuitem]'

    // Invites first: Alex is not in Weekend crew yet.
    for (const viewport of viewports) {
      const phone = viewport.phone
      await screen('invite (new user)', viewport, {
        path: `/invite/${data.weekendCode}`,
        shot: phone ? undefined : '01-invite.png',
      })
      await screen('invite (signed in)', viewport, { who: alex, path: `/invite/${data.weekendCode}` })
      // A Work channel's invite asks Alex, who has no work profile yet, for one above Join.
      await screen('invite work (signed in)', viewport, {
        who: alex,
        path: `/invite/${data.atlasCode}`,
        shot: phone ? 'invite-work-phone.png' : 'invite-work.png',
        setup: async (page) => {
          await page.locator('[data-work-field="firstName"]').fill('Alex')
          await page.getByRole('button', { name: 'Join Atlas team' }).click()
          await page.locator('[data-work-profile] [role=alert]').waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      await screen('invite work (new user)', viewport, {
        path: `/invite/${data.atlasCode}`,
        setup: async (page) => {
          await page.getByPlaceholder('Your nickname').fill('Robin')
          await page.getByPlaceholder('Email').fill('robin.new@example.com')
          await page.getByPlaceholder(/^Password/).fill('a strong password')
          await page.getByRole('button', { name: 'Join', exact: true }).click()
          await page.locator('[data-work-profile]').waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      await screen('invite (new user, problem)', viewport, {
        path: `/invite/${data.weekendCode}`,
        setup: async (page) => {
          await page.getByPlaceholder('Your nickname').fill('Robin')
          await page.getByPlaceholder('Email').fill('not an email')
          await page.getByRole('button', { name: 'Show password' }).click()
          await page.getByRole('button', { name: 'Join', exact: true }).click()
          await page.getByText('Enter a valid email.').waitFor({ timeout: 5000 })
          // Off the button: the glass swells under the pointer, which is not the layout.
          await page.mouse.move(0, 0)
          await settle(page, 900)
        },
      })
      // No session: speik.app itself is the landing page; the login page, its errors, and the ways back in.
      await screen('landing', viewport, { path: '/', check: { tall: true } })
      await screen('login', viewport, { path: '/login' })
      await screen('login (wrong password)', viewport, {
        path: '/login',
        setup: async (page) => {
          await page.getByPlaceholder('Email').fill('alex@example.com')
          await page.getByPlaceholder('Password').fill('not the password')
          await page.getByRole('button', { name: 'Show password' }).click()
          await page.getByRole('button', { name: 'Log in' }).click()
          await page.getByText('Wrong email or password.').waitFor({ timeout: 5000 })
          // Off the button: the glass swells under the pointer, which is not the layout.
          await page.mouse.move(0, 0)
          await settle(page, 900)
        },
      })
      // Open sign-up, with no invite: the form, a server error, and where the new account lands.
      await screen('sign up', viewport, { path: '/sign-up' })
      await screen('sign up (email taken)', viewport, {
        path: '/sign-up',
        setup: async (page) => {
          await page.getByPlaceholder('Your nickname').fill('Alex')
          await page.getByPlaceholder('Email').fill('alex@example.com')
          await page.getByPlaceholder(/^Password/).fill('a strong password')
          await page.getByRole('button', { name: 'Show password' }).click()
          await page.getByRole('button', { name: 'Create account' }).click()
          await page
            .getByText('That email already has an account. Log in instead.')
            .waitFor({ timeout: 5000 })
          // Off the button: the glass swells under the pointer, which is not the layout.
          await page.mouse.move(0, 0)
          await settle(page, 900)
        },
      })
      await screen('not in a channel (new account)', viewport, {
        who: robin,
        path: '/',
        setup: async (page) => {
          await page.getByText('You’re not in a channel').waitFor({ timeout: 10000 })
        },
      })
      await screen('add channel dialog (email not confirmed)', viewport, {
        who: robin,
        path: '/',
        setup: async (page) => {
          await page.getByRole('button', { name: 'Add a channel' }).click()
          await page.getByText('Confirm your email first.', { exact: false }).waitFor({ timeout: 5000 })
          await settle(page)
          return '[role=dialog]:not([aria-label="Channels and rooms"])'
        },
      })
      await screen('forgot password', viewport, { path: '/forgot-password?email=alex%40example.com' })
      await screen('forgot password (sent)', viewport, {
        path: '/forgot-password?email=nobody%40example.com',
        setup: async (page) => {
          await page.getByRole('button', { name: 'Send link' }).click()
          await page.getByText('Check your email').waitFor({ timeout: 5000 })
        },
      })
      await screen('reset password', viewport, { path: '/reset-password/a-one-time-token' })
      await screen('reset password (used)', viewport, {
        path: '/reset-password/a-one-time-token',
        setup: async (page) => {
          await page.getByPlaceholder(/New password/).fill('a new password')
          await page.getByRole('button', { name: 'Save password' }).click()
          await page.getByText('This link doesn’t work').waitFor({ timeout: 5000 })
        },
      })
      await screen('verify email (used)', viewport, {
        path: '/verify-email/a-one-time-token',
        setup: async (page) => {
          await page.getByText('This link doesn’t work').waitFor({ timeout: 5000 })
        },
      })
      await screen('sign-in link', viewport, { path: '/sign-in/a-one-time-token' })
      await screen('sign-in link (used)', viewport, {
        path: '/sign-in/a-one-time-token',
        setup: async (page) => {
          await page.getByRole('button', { name: 'Sign in' }).click()
          await page.getByText('This link doesn’t work').waitFor({ timeout: 5000 })
        },
      })
    }
    await alex.post(`/invites/${data.weekendCode}/accept`)
    let standupId = ''
    let retroId = ''
    let retroNotesId = ''
    // Alex in Weekend crew's meetings now: asked to Warm-up games and Check-in (no answer yet),
    // going to Map vote, and the owner of Stream setup, which Leo declined with a reason.
    {
      const day = 86_400_000
      const from = new Date(Date.now() - 2 * day).toISOString()
      const to = new Date(Date.now() + 6 * day).toISOString()
      const { meetings } = await alex.get(`/channels/${weekend}/meetings?from=${from}&to=${to}`)
      const byTitle = (title) => meetings.find((meeting) => meeting.title === title)
      for (const title of ['Warm-up games', 'Check-in', 'Map vote']) {
        const meeting = byTitle(title)
        const owner = [maya, data.leo, data.bart].find((client) => client.user.id === meeting.ownerId)
        await owner.patch(`/meetings/${meeting.id}`, { invited: [...meeting.invited, alex.user.id] })
      }
      await alex.put(`/meetings/${byTitle('Map vote').id}/answer`, { answer: 'going' })
      await data.leo.put(`/meetings/${byTitle('Map vote').id}/answer`, { answer: 'maybe' })
      const start = new Date(Date.now() + 2 * day)
      start.setHours(18, 0, 0, 0)
      const { meeting: setup } = await alex.post(`/channels/${weekend}/meetings`, {
        title: 'Stream setup',
        startsAt: start.toISOString(),
        endsAt: new Date(start.getTime() + 60 * 60_000).toISOString(),
        invited: [maya.user.id, data.leo.user.id, data.bart.user.id],
        repeat: { every: 'week', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' },
      })
      await data.leo.put(`/meetings/${setup.id}/answer`, {
        answer: 'declined',
        reason: 'Work runs late on Thursdays. I will read the notes after.',
      })
      await maya.put(`/meetings/${setup.id}/answer`, { answer: 'maybe' })
      await data.bart.put(`/meetings/${setup.id}/answer`, { answer: 'going' })
      // Alex's Standup, live now: Maya has not come, Leo declined with a reason, Bart (not invited)
      // will knock.
      const { meeting: standup } = await alex.post(`/channels/${weekend}/meetings`, {
        title: 'Standup',
        startsAt: new Date(Date.now() - 2 * 60_000).toISOString(),
        endsAt: new Date(Date.now() + 28 * 60_000).toISOString(),
        invited: [maya.user.id, data.leo.user.id],
      })
      await data.leo.put(`/meetings/${standup.id}/answer`, {
        answer: 'declined',
        reason: 'At the dentist until 11.',
      })
      standupId = standup.id
      // Alex's Retro, ended early: Alex and Maya came (Leo did not) and left notes in its chat.
      const { meeting: retro } = await alex.post(`/channels/${weekend}/meetings`, {
        title: 'Retro',
        startsAt: new Date(Date.now() - 50 * 60_000).toISOString(),
        endsAt: new Date(Date.now() + 10 * 60_000).toISOString(),
        invited: [maya.user.id, data.leo.user.id],
      })
      const { rooms: withRetro } = await alex.get(`/channels/${weekend}/rooms`)
      const retroRoom = withRetro.find((room) => room.meeting?.id === retro.id)
      const voice = (event, who) => voiceEvent(stack.api, stack.webhook, event, retroRoom.id, who.user.id)
      await voice('participant_joined', alex)
      await voice('participant_joined', maya)
      const { message: notes } = await maya.post(`/rooms/${retroRoom.id}/messages`, {
        body: 'Notes: keep the bracket draw on Friday, move warm-ups to 19:00.',
      })
      retroId = retro.id
      retroNotesId = notes.id
      await alex.post(`/rooms/${retroRoom.id}/messages`, { body: 'Agreed. I will update the calendar.' })
      await voice('participant_left', maya)
      await voice('participant_left', alex)
      await alex.post(`/meetings/${retro.id}/end`)
      // Alex's Inbox: the invites and Leo's declines above, and Map vote moved by an hour, a
      // cancelled meeting, and Sound check about to start (its reminder comes with the server's
      // next tick, within 15 seconds).
      const mapVote = byTitle('Map vote')
      const mapOwner = [maya, data.leo, data.bart].find((client) => client.user.id === mapVote.ownerId)
      await mapOwner.patch(`/meetings/${mapVote.id}`, {
        startsAt: new Date(Date.parse(mapVote.startsAt) + 60 * 60_000).toISOString(),
        endsAt: new Date(Date.parse(mapVote.endsAt) + 60 * 60_000).toISOString(),
      })
      const scrimStart = new Date(Date.now() + 3 * day)
      scrimStart.setHours(20, 0, 0, 0)
      const { meeting: scrim } = await maya.post(`/channels/${weekend}/meetings`, {
        title: 'Scrim night',
        startsAt: scrimStart.toISOString(),
        endsAt: new Date(scrimStart.getTime() + 90 * 60_000).toISOString(),
        invited: [alex.user.id, data.leo.user.id],
      })
      await maya.del(`/meetings/${scrim.id}`)
      await maya.post(`/channels/${weekend}/meetings`, {
        title: 'Sound check',
        startsAt: new Date(Date.now() + 4 * 60_000).toISOString(),
        endsAt: new Date(Date.now() + 19 * 60_000).toISOString(),
        invited: [alex.user.id],
      })
    }
    // Tasks in Weekend crew: Maya's Tournament project (key CUP), items in every step of the flow,
    // every type and priority, some Alex's, one with no one on it and one done. Sprint 1 runs (In
    // progress at its limit of 2), Sprint 2 is planned, two items wait in the backlog. A second
    // project, Summer league (SUM), has a finished sprint behind it and the next one planned, so
    // Start sprint can set the plan against what each person usually finishes.
    let firstItemKey = ''
    let firstItemId = ''
    {
      const { project } = await maya.post(`/channels/${weekend}/projects`, { name: 'Tournament', key: 'CUP' })
      data.cupProjectId = project.id
      const [todo, doing, review, done] = project.statuses.map((status) => status.id)
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
      const { sprint: one } = await maya.post(`/projects/${project.id}/sprints`)
      const { sprint: two } = await maya.post(`/projects/${project.id}/sprints`)
      const items = [
        ['Book the tournament server for Saturday', 'task', 'high', alex, todo, 3, one],
        ['Bracket page shows the wrong seed after a forfeit', 'bug', 'highest', maya, doing, 5, one],
        ['Players can sign up as a team of five', 'story', 'medium', alex, review, 8, one],
        ['Pick the map pool for round one', 'task', 'low', data.leo, done, 2, one],
        ['Stream overlay with team names and score', 'story', 'high', data.bart, doing, 5, one],
        ['Prize list for the top three teams', 'task', 'medium', null, todo, null, null],
        ['Voice drops when the referee joins mid-match', 'bug', 'high', alex, todo, 3, one],
        ['Check-in page for team captains', 'story', 'medium', maya, todo, 5, two],
        ['Rules page in plain words', 'task', 'low', data.leo, todo, 2, two],
        ['Replay links after each match', 'story', 'low', null, todo, null, null],
      ]
      for (const [title, type, priority, who, statusId, points, sprint] of items) {
        const { item } = await maya.post(`/projects/${project.id}/items`, {
          title,
          type,
          priority,
          points,
          sprintId: sprint ? sprint.id : null,
          assigneeId: who ? who.user.id : null,
          ...(title.startsWith('Book')
            ? {
                dueOn: tomorrow,
                description: 'Ask for the EU box, 16 slots.\nConfirm with Leo before Friday.',
              }
            : {}),
        })
        if (!firstItemKey) {
          firstItemKey = item.key
          firstItemId = item.id
        }
        if (statusId !== todo) await maya.patch(`/items/${item.id}`, { statusId })
      }
      // The first item's conversation: Leo's note with a config block, a question to Leo he
      // answered, and one Maya asked Alex that waits on him.
      await data.leo.post(`/items/${firstItemId}/comments`, {
        body: 'The EU box has 16 slots, enough for Saturday. This is what I set:\n```\nslots = 16\nregion = eu-central\ntickrate = 128\n```',
      })
      const { comment: question } = await maya.post(`/items/${firstItemId}/comments`, {
        body: `<@${data.leo.user.id}> is the box free on Saturday afternoon?`,
        ask: true,
      })
      await data.leo.post(`/items/${firstItemId}/comments`, {
        body: 'Yes, free from 12:00 until late.',
        parentId: question.id,
      })
      await maya.post(`/items/${firstItemId}/comments`, {
        body: `<@${alex.user.id}> can you confirm the slot count with the captains before Friday?`,
        ask: true,
      })
      const today = new Date()
      const day = (offset) => {
        const date = new Date(today.getTime() + offset * 86_400_000)
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
      }
      // Tasks meet chat and meetings: Alex made a task from Leo's message in the planning room (the
      // message shows its status), Maya's message names two keys (live cards under it), a task was
      // made from the Retro's notes and another put on the Retro. Due dates: one of Alex's today,
      // Maya's in two days, beside Book the server tomorrow.
      {
        const { message: report } = await data.leo.post(`/rooms/${rooms.longRoom.id}/messages`, {
          body: 'The referee lost voice twice last night when the second team joined.',
        })
        await alex.post(`/projects/${project.id}/items`, {
          title: 'Referee loses voice when a second team joins',
          type: 'bug',
          priority: 'high',
          assigneeId: alex.user.id,
          sourceMessageId: report.id,
        })
        await maya.post(`/rooms/${rooms.longRoom.id}/messages`, {
          body: 'CUP-2 is the one blocking Saturday. CUP-3 is close, review it tonight?',
        })
        if (retroNotesId) {
          await maya.post(`/projects/${project.id}/items`, {
            title: 'Move warm-ups to 19:00 on the schedule',
            assigneeId: alex.user.id,
            sourceMessageId: retroNotesId,
          })
          await maya.post(`/projects/${project.id}/items`, {
            title: 'Bracket draw on Friday',
            assigneeId: maya.user.id,
            meetingId: retroId,
          })
        }
        const { item: voiceDrops } = await maya.get(`/channels/${weekend}/items/CUP-7`)
        await maya.patch(`/items/${voiceDrops.id}`, { dueOn: day(0) })
        const { item: bracket } = await maya.get(`/channels/${weekend}/items/CUP-2`)
        await maya.patch(`/items/${bracket.id}`, { dueOn: day(2) })
      }
      // Epics: Saturday tournament holds the server, sign-ups, the map pool and the voice bug;
      // Stream night holds the overlay. Booking the server has three sub-tasks, one done.
      {
        const epic = async (title, keys) => {
          const { item } = await maya.post(`/projects/${project.id}/items`, { type: 'epic', title })
          for (const key of keys) {
            const { item: child } = await maya.get(`/channels/${weekend}/items/${key}`)
            await maya.patch(`/items/${child.id}`, { parentId: item.id })
          }
          return item
        }
        data.epicKey = (await epic('Saturday tournament', ['CUP-1', 'CUP-3', 'CUP-4', 'CUP-7'])).key
        await epic('Stream night', ['CUP-5'])
        const subtasks = [
          ['Ask Leo for the EU box', data.leo, done],
          ['Confirm the slot count with captains', alex, todo],
          ['Share the server address in #general', null, todo],
        ]
        for (const [title, who, statusId] of subtasks) {
          const { item } = await maya.post(`/projects/${project.id}/items`, {
            type: 'subtask',
            title,
            parentId: firstItemId,
            assigneeId: who ? who.user.id : null,
          })
          if (statusId !== todo) await maya.patch(`/items/${item.id}`, { statusId })
        }
      }
      // Links: sign-ups (CUP-3, Alex's) wait on the bracket bug Maya is on and block the check-in
      // page; they relate to replay links. The referee report duplicates the voice bug.
      {
        const byKey = async (key) => (await maya.get(`/channels/${weekend}/items/${key}`)).item
        const [bracket, signUps, checkIn, replays, voice, referee] = await Promise.all(
          ['CUP-2', 'CUP-3', 'CUP-8', 'CUP-10', 'CUP-7', 'CUP-11'].map(byKey),
        )
        const link = (item, way, other) => maya.post(`/items/${item.id}/links`, { way, itemId: other.id })
        await link(signUps, 'blocked_by', bracket)
        await link(signUps, 'blocks', checkIn)
        await link(signUps, 'relates', replays)
        await link(referee, 'duplicates', voice)
        data.linkedKey = signUps.key
      }
      // Alex's own saved view on the project.
      await alex.post(`/projects/${project.id}/views`, {
        name: 'Urgent bugs',
        filter: { types: ['bug'], priorities: ['high', 'highest'] },
      })
      await maya.post(`/sprints/${one.id}/start`, {
        goal: 'Ready for Saturday',
        startsOn: day(-3),
        endsOn: day(9),
      })
      await maya.patch(`/sprints/${two.id}`, { goal: 'Sign-ups open' })
      await maya.patch(`/statuses/${doing}`, { wipLimit: 2 })

      const { project: league } = await maya.post(`/channels/${weekend}/projects`, {
        name: 'Summer league',
        key: 'SUM',
      })
      const leagueDone = league.statuses.at(-1).id
      const { sprint: past } = await maya.post(`/projects/${league.id}/sprints`)
      const { sprint: next } = await maya.post(`/projects/${league.id}/sprints`)
      for (const [title, who, points, sprint, finished] of [
        ['League table page', alex, 5, past, true],
        ['Weekly fixtures post', maya, 3, past, true],
        ['Team logos on the table', data.leo, 2, past, true],
        ['Fixtures generator', alex, 8, next, false],
        ['Result form for captains', maya, 2, next, false],
        ['Season archive', data.leo, 3, next, false],
      ]) {
        const { item } = await maya.post(`/projects/${league.id}/items`, {
          title,
          points,
          sprintId: sprint.id,
          assigneeId: who.user.id,
        })
        if (finished) await maya.patch(`/items/${item.id}`, { statusId: leagueDone })
      }
      await maya.post(`/sprints/${past.id}/start`, { startsOn: day(-17), endsOn: day(-4) })
      await maya.post(`/sprints/${past.id}/finish`, { moveTo: null })
      data.leagueId = league.id
    }

    for (const viewport of viewports) {
      const phone = viewport.phone
      console.log(`\n${viewport.name}`)
      const headers = !phone

      await screen('room chat', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { headers, hover: phone ? [] : [sidebarRows] },
        shot: phone ? '08-phone.png' : '02-room-chat.png',
      })

      if (!phone && want('room row detail') && shotsDir && viewport.name === '1440x900') {
        const { page, context } = await open(viewport, alex, roomPath(friday, rooms.gameNight), 3)
        await page.locator(sidebarRows, { hasText: 'Study' }).first().hover()
        await sleep(300)
        const list = await page.locator('[data-panel=rooms]').boundingBox()
        const add = await page.locator('[data-panel=rooms] [data-row]', { hasText: 'Add room' }).boundingBox()
        mkdirSync(shotsDir, { recursive: true })
        await page.screenshot({
          path: join(shotsDir, '11-room-row-detail.png'),
          clip: { x: list.x, y: list.y, width: list.width, height: add.y + add.height + 16 - list.y },
        })
        console.log('        wrote 11-room-row-detail.png')
        await context.close()
      }

      await screen('chat-only room', viewport, {
        who: alex,
        path: roomPath(friday, rooms.news),
        check: { headers, hover: phone ? [] : [sidebarRows] },
      })
      // Replies, reactions, mentions and editing (the seed puts each in announcements).
      const news = { who: alex, path: roomPath(friday, rooms.news) }
      const field = (page) => page.getByRole('combobox', { name: /^Message / })
      /** Shows a message's tools: hover with a mouse, a tap on a phone. */
      const tools = async (page, text) => {
        const message = page.locator('[data-message]', { hasText: text })
        if (phone) await message.locator('p').first().tap()
        else await message.hover()
        await settle(page, 300)
        return message
      }
      await screen('message tools', viewport, {
        ...news,
        check: { headers, hover: phone ? [] : ['[data-tools] button'] },
        setup: async (page) => {
          await tools(page, 'Nine works for me')
        },
      })
      await screen('reaction row', viewport, {
        ...news,
        check: { headers, hover: phone ? [] : ['[data-tools] button'] },
        setup: async (page) => {
          const message = await tools(page, 'can we start at nine')
          await message.getByRole('button', { name: 'Add reaction' }).click()
          await settle(page, 300)
        },
      })
      await screen('reaction added', viewport, {
        ...news,
        check: { headers, hover: phone ? [] : ['[data-reactions] button'] },
        setup: async (page) => {
          const message = await tools(page, 'can we start at nine')
          // A second press would take the emoji back: an earlier size's run has already added it.
          if (!(await message.locator('[data-reactions]').count())) {
            await message.getByRole('button', { name: 'Add reaction' }).click()
            await message.getByRole('button', { name: 'React with 🔥' }).click()
          }
          await message.locator('[data-reactions]').waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      await screen('replying', viewport, {
        ...news,
        check: { headers, hover: phone ? [] : ['[data-draft] button'] },
        setup: async (page) => {
          const message = await tools(page, 'can we start at nine')
          await message.getByRole('button', { name: 'Reply' }).click()
          await page.locator('[data-draft]').waitFor({ timeout: 5000 })
          await field(page).pressSequentially('Yes, nine')
          await settle(page, 300)
        },
      })
      await screen('editing a message', viewport, {
        ...news,
        check: { headers, hover: phone ? [] : ['[data-draft] button'] },
        setup: async (page) => {
          if (phone) {
            const message = await tools(page, 'Nine works for me')
            await message.getByRole('button', { name: 'Edit message' }).click()
          } else {
            await field(page).click()
            await field(page).press('ArrowUp')
          }
          await page.locator('[data-draft]').waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      await screen('mention suggestions', viewport, {
        ...news,
        check: { hover: phone ? [] : ['[role=option]'] },
        setup: async (page) => {
          await field(page).click()
          await field(page).pressSequentially('thanks @')
          await page.getByRole('listbox', { name: 'People' }).waitFor({ timeout: 5000 })
          await field(page).press('ArrowDown')
          await settle(page, 300)
          return '.ts-suggest'
        },
      })
      // Images and voice messages (the seed adds one of each to announcements when files are on).
      const fixture = fileURLToPath(new URL('./audit/fixtures/board.webp', import.meta.url))
      await screen('image attached', viewport, {
        who: alex,
        path: roomPath(friday, rooms.news),
        check: {
          headers,
          hover: phone ? [] : ['[aria-label="Remove image"]', '[aria-label="Add an image"]'],
        },
        setup: async (page) => {
          await page.locator('input[type=file]').setInputFiles(fixture)
          await page.getByText('Goes with your next message').waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      await screen('recording a voice message', viewport, {
        who: alex,
        path: roomPath(friday, rooms.news),
        check: { headers, hover: phone ? [] : ['[aria-label="Cancel recording"]'] },
        setup: async (page) => {
          await page.context().grantPermissions(['microphone'])
          await page.getByRole('button', { name: 'Record a voice message' }).click()
          await page.getByText('Recording', { exact: true }).waitFor({ timeout: 5000 })
          await settle(page, 1200)
          return '[data-recording]'
        },
      })
      await screen('voice message playing', viewport, {
        who: alex,
        path: roomPath(friday, rooms.news),
        check: { headers },
        setup: async (page) => {
          await page.getByRole('button', { name: 'Play voice message' }).click()
          await page.getByRole('button', { name: 'Pause voice message' }).waitFor({ timeout: 5000 })
          await settle(page, 1000)
          return '[data-attachment=audio]'
        },
      })
      await screen('image open', viewport, {
        who: alex,
        path: roomPath(friday, rooms.news),
        check: { hover: phone ? [] : ['[role=dialog] a[download]'] },
        setup: async (page) => {
          await page.getByRole('button', { name: /^Open image from / }).click()
          await page.locator('[role=dialog] img').waitFor({ timeout: 5000 })
          await settle(page, 500)
          return '[role=dialog]'
        },
      })
      for (const [label, room] of [
        ['member list', rooms.gameNight],
        ['member list (chat-only room)', rooms.news],
      ])
        await screen(label, viewport, {
          who: alex,
          path: roomPath(friday, room),
          check: { headers, hover: ['[aria-label="Hide members"]'] },
          setup: async (page) => {
            await page.getByRole('button', { name: 'Show members' }).first().click()
            await page.getByRole('heading', { name: /Online/ }).waitFor({ timeout: 5000 })
            await settle(page, 300)
          },
        })
      await screen('someone typing', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { headers },
        setup: async (page) => {
          await maya.post(`/rooms/${rooms.gameNight.id}/typing`)
          await sam.post(`/rooms/${rooms.gameNight.id}/typing`)
          await page.locator('[data-typing]').waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      if (!phone) {
        await screen('chat hidden', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          check: { headers: false, hover: ['[aria-label^="Show chat"]'] },
          setup: async (page) => {
            await page.getByRole('button', { name: 'Hide chat' }).click()
            await settle(page, 300)
            // A message while the chat is away puts the dot on the way back.
            await maya.post(`/rooms/${rooms.gameNight.id}/messages`, { body: 'are you watching?' })
            await page.getByRole('button', { name: 'Show chat, new messages' }).waitFor({ timeout: 5000 })
          },
        })
        await screen('chat widened', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          check: { headers },
          setup: async (page) => {
            const handle = page.getByRole('separator', { name: 'Resize chat' })
            await handle.focus()
            for (let i = 0; i < 10; i++) await handle.press('ArrowLeft')
            await settle(page, 300)
          },
        })
      }
      await screen('locked room (member)', viewport, {
        who: sam,
        path: roomPath(friday, rooms.movies),
        check: { headers },
        shot: phone ? undefined : '03-locked-room.png',
      })
      await screen('locked room (admin)', viewport, {
        who: alex,
        path: roomPath(friday, rooms.movies),
        check: { headers },
      })
      await screen('long history', viewport, {
        who: alex,
        path: roomPath(weekend, rooms.history),
        check: { headers },
        setup: async (page) => {
          // Scroll to the top: the older page loads above.
          await page.locator('[role=log]').evaluate((el) => {
            el.scrollTop = -el.scrollHeight
          })
          await settle(page, 800)
        },
      })
      await screen('long names and messages', viewport, {
        who: alex,
        path: roomPath(weekend, rooms.longRoom),
        check: { headers, hover: phone ? [] : [sidebarRows, '[role=log] a[href]'] },
      })
      await screen('channel with no rooms', viewport, {
        who: data.leo,
        path: `/c/${data.bookClub}`,
        check: { hover: phone ? [] : [sidebarRows] },
      })
      await screen('dock and room unread', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { headers },
        shot: phone ? undefined : '04-dock-unread.png',
        setup: async (page) => {
          await maya.post(`/rooms/${rooms.history.id}/messages`, { body: 'anyone free on Saturday?' })
          await maya.post(`/rooms/${rooms.lounge.id}/messages`, { body: 'Lounge is open' })
          await page.waitForSelector(phone ? '[data-testid=unread-dot]' : '[data-testid=room-unread]', {
            timeout: 5000,
          })
          await settle(page, 400)
        },
      })
      await screen('channel menu', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { hover: [menuItems] },
        shot: phone ? undefined : '05-channel-menu.png',
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          await page.getByRole('button', { name: 'Channel options' }).click()
          await settle(page, 400)
          return '[role=menu]'
        },
      })
      await screen('emoji suggestions', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { hover: phone ? [] : ['[role=option]'] },
        setup: async (page) => {
          const field = page.getByRole('combobox', { name: /^Message / })
          await field.click()
          await field.pressSequentially('nice :smi')
          await page.getByRole('listbox', { name: 'Emoji' }).waitFor({ timeout: 5000 })
          await field.press('ArrowDown')
          await settle(page, 300)
          return '.ts-suggest'
        },
      })
      // The chat in its own window (no such window on a phone): what the app shows in its place,
      // with the header's control pressed, then the window itself. The window has its own size,
      // whatever the app's, so it is checked once: as it opens, pulled small, and on a chat-only
      // room with a long history.
      if (!phone) {
        for (const [label, room] of [
          ['chat moved to its own window', rooms.gameNight],
          ['chat moved to its own window (chat-only room)', rooms.news],
        ])
          await screen(label, viewport, {
            who: alex,
            path: roomPath(friday, room),
            check: { headers, hover: ['[aria-label="Bring chat back"]'] },
            shot: room === rooms.gameNight ? '21-chat-moved.png' : undefined,
            setup: async (page) => {
              await chatWindow(page)
              await page.locator('[data-chat-away]').waitFor({ timeout: 5000 })
            },
          })
      }
      if (viewport.name === '1440x900') {
        await screen('chat window', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          shot: '20-chat-window.png',
          setup: async (page) => ({ page: await chatWindow(page) }),
        })
        await screen('chat window pulled small', viewport, {
          who: alex,
          path: roomPath(weekend, rooms.longRoom),
          setup: async (page) => ({ page: await chatWindow(page, { width: 260, height: 320 }) }),
        })
        await screen('chat window (chat-only room)', viewport, {
          who: alex,
          path: roomPath(friday, rooms.news),
          setup: async (page) => ({ page: await chatWindow(page) }),
        })
        await screen('chat window emoji suggestions', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          check: { hover: ['[role=option]'] },
          setup: async (page) => {
            const view = await chatWindow(page)
            const field = view.getByRole('combobox', { name: /^Message / })
            await field.pressSequentially('nice :smi')
            await view.getByRole('listbox', { name: 'Emoji' }).waitFor({ timeout: 5000 })
            await settle(view, 300)
            return { page: view, scope: '.ts-suggest' }
          },
        })
      }
      await screen('room menu', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { hover: [menuItems] },
        setup: async (page) => {
          await page.getByRole('button', { name: 'Room options' }).click()
          await settle(page, 400)
          return '[role=menu]'
        },
      })
      // Right-click menus (desktop: a phone keeps its "…" menus and taps).
      if (!phone) {
        await screen('room right-click', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          check: { hover: [menuItems] },
          setup: async (page) => {
            await page
              .locator('[data-panel=rooms] a[data-row]', { hasText: 'Lounge' })
              .click({ button: 'right' })
            await settle(page, 400)
            return '[role=menu]'
          },
        })
        await screen('channel right-click', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          check: { hover: [menuItems] },
          setup: async (page) => {
            await page
              .getByRole('navigation', { name: 'Channels' })
              .getByRole('link')
              .first()
              .click({ button: 'right' })
            await settle(page, 400)
            return '[role=menu]'
          },
        })
        await screen('room right-click: delete asks', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          setup: async (page) => {
            await page
              .locator('[data-panel=rooms] a[data-row]', { hasText: 'Movies' })
              .click({ button: 'right' })
            await page.getByRole('menuitem', { name: 'Delete room' }).click()
            // The confirm names the room right-clicked, not the one open.
            await page.getByRole('alertdialog', { name: 'Delete Movies?' }).waitFor({ timeout: 5000 })
            await settle(page)
            return '[role=alertdialog]'
          },
        })
        await screen('channel right-click: members', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          setup: async (page) => {
            await page
              .getByRole('navigation', { name: 'Channels' })
              .getByRole('link')
              .nth(1)
              .click({ button: 'right' })
            await page.getByRole('menuitem', { name: 'Members' }).click()
            await page.getByRole('dialog', { name: 'Members' }).waitFor({ timeout: 5000 })
            await settle(page)
            return '[role=dialog]:not([aria-label="Channels and rooms"])'
          },
        })
        await screen('member right-click', viewport, {
          who: alex,
          path: roomPath(friday, rooms.news),
          check: { hover: [menuItems] },
          setup: async (page) => {
            const show = page.getByRole('button', { name: 'Show members' })
            if (await show.count()) await show.click()
            await page.locator('[data-panel=members] li', { hasText: 'Leo' }).click({ button: 'right' })
            await settle(page, 400)
            return '[role=menu]'
          },
        })
        await screen('message right-click', viewport, {
          who: alex,
          path: roomPath(friday, rooms.news),
          check: { hover: [menuItems] },
          setup: async (page) => {
            await page
              .locator('[data-message]', { hasText: 'Nine works for me' })
              .locator('p')
              .first()
              .click({ button: 'right' })
            await settle(page, 400)
            return '[role=menu]'
          },
        })
      }
      await screen('members dialog', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        shot: phone ? undefined : '06-members.png',
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          await page.getByRole('button', { name: 'Channel options' }).click()
          await page.getByRole('menuitem', { name: 'Members' }).click()
          await settle(page)
          return '[role=dialog]:not([aria-label="Channels and rooms"])'
        },
      })
      await screen('member options', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { hover: [menuItems] },
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          await page.getByRole('button', { name: 'Channel options' }).click()
          await page.getByRole('menuitem', { name: 'Members' }).click()
          await settle(page)
          await page.getByRole('button', { name: 'Options for Leo' }).click()
          await settle(page, 400)
          return '[role=menu]'
        },
      })
      // Roles and moderation. Sam is a manager, Priya muted, Jon timed out; Alex is the site admin.
      const openMembers = async (page) => {
        if (phone) {
          await page.getByRole('button', { name: /Channels and rooms/ }).click()
          await settle(page, 400)
        }
        await page.getByRole('button', { name: 'Channel options' }).click()
        await page.getByRole('menuitem', { name: 'Members' }).click()
        await settle(page)
      }
      await screen('mod: member options (manager)', viewport, {
        who: sam,
        path: roomPath(friday, rooms.gameNight),
        check: { hover: [menuItems] },
        setup: async (page) => {
          await openMembers(page)
          await page.getByRole('button', { name: 'Options for Leo' }).click()
          await settle(page, 400)
          return '[role=menu]'
        },
      })
      for (const [label, item] of [
        ['mod: time out dialog', 'Time out'],
        ['mod: move dialog', 'Move to'],
      ]) {
        await screen(label, viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          setup: async (page) => {
            await openMembers(page)
            await page.getByRole('button', { name: 'Options for Leo' }).click()
            await settle(page, 400)
            await page.getByRole('menuitem', { name: item }).click()
            await settle(page)
            return '[data-choice]'
          },
        })
      }
      await screen('mod: timed out (chat)', viewport, {
        who: jon,
        path: roomPath(friday, rooms.lounge),
        check: { headers },
      })
      await screen('mod: member list hover', viewport, {
        who: alex,
        path: roomPath(friday, rooms.news),
        check: { headers, hover: ['[aria-label="Options for Leo"]'] },
        setup: async (page) => {
          await page.getByRole('button', { name: 'Show members' }).first().click()
          await page.getByRole('heading', { name: /Online/ }).waitFor({ timeout: 5000 })
          await page.getByText('Leo', { exact: true }).last().hover()
          await settle(page, 300)
        },
      })
      await screen('mod: delete message hover', viewport, {
        who: sam,
        path: roomPath(friday, rooms.gameNight),
        check: { headers },
        setup: async (page) => {
          if (phone) return
          await page.getByText('got it').hover()
          await settle(page, 300)
        },
      })
      await screen('mod: profile menu', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { hover: [menuItems] },
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          await page.getByRole('button', { name: /profile menu/ }).click()
          await settle(page, 400)
          return '[role=menu]'
        },
      })
      await screen('mod: admin page', viewport, {
        who: alex,
        path: '/admin',
        check: { headers },
        shot: phone ? 'admin-phone.png' : 'admin.png',
      })
      await screen('mod: admin options', viewport, {
        who: alex,
        path: '/admin',
        check: { hover: [menuItems] },
        setup: async (page) => {
          await page.getByRole('button', { name: 'Options for Maya' }).click()
          await settle(page, 400)
          return '[role=menu]'
        },
      })
      for (const [label, item, scopeName, after] of [
        ['channel settings dialog', 'Channel settings', 'channel'],
        // Pressed: the lines under "Who can invite" and "Slow mode" change with the pick.
        [
          'channel settings dialog (picked)',
          'Channel settings',
          'channel',
          async (page) => {
            await page.getByRole('radio', { name: 'Everyone' }).evaluate((el) => el.click())
            await page.getByRole('radio', { name: '30 seconds' }).evaluate((el) => el.click())
            await page.getByRole('radio', { name: 'Amber' }).evaluate((el) => el.click())
            const work = page.locator('[data-channel-kind] label', { hasText: 'Work' })
            await work.scrollIntoViewIfNeeded()
            await work.click()
            // Both switches on: their lines say what each turns on.
            for (const toggle of await page.locator('[role=dialog] [role=switch]').all()) await toggle.click()
            // Clicking them scrolls the form; back to its top, where the other picks were checked.
            await page
              .locator('[role=dialog] form > div')
              .first()
              .evaluate((el) => el.scrollTo(0, 0))
            await settle(page, 400)
          },
        ],
        ['invite dialog', 'Invite people', 'channel'],
        [
          'invite toast',
          'Invite people',
          'toast',
          async (page) => {
            await page.getByRole('button', { name: 'Copy link' }).click()
            await settle(page)
          },
        ],
        ['delete channel confirm', 'Delete channel', 'alert'],
      ]) {
        await screen(label, viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          shot:
            label === 'channel settings dialog (picked)'
              ? phone
                ? 'channel-settings-phone.png'
                : 'channel-settings.png'
              : undefined,
          setup: async (page) => {
            if (phone) {
              await page.getByRole('button', { name: /Channels and rooms/ }).click()
              await settle(page, 400)
            }
            await page.getByRole('button', { name: 'Channel options' }).click()
            await page.getByRole('menuitem', { name: item }).click()
            await settle(page)
            if (after) await after(page)
            if (scopeName === 'toast') return undefined
            return scopeName === 'alert'
              ? '[role=alertdialog]'
              : '[role=dialog]:not([aria-label="Channels and rooms"])'
          },
        })
      }
      // Calendar and Tasks (on in Weekend crew only): their rows above the rooms, and the panel
      // each opens in the stage's and chat's place. On a phone the rows are in the sheet.
      const calendarPath = `/c/${weekend}/calendar`
      await screen('calendar week', viewport, {
        who: alex,
        path: calendarPath,
        check: { headers, hover: phone ? [] : ['[data-tool]', '[data-meeting]', '[data-due-task]'] },
        shot: phone ? 'calendar-phone.png' : 'calendar-week.png',
      })
      // Your day, from the date tile in the dock (in the sheet on a phone): Alex's live Standup with
      // Join, the rest of today, earlier today and the coming days.
      await screen('your day', viewport, {
        who: alex,
        path: phone ? calendarPath : '/c/' + weekend,
        check: {
          headers,
          hover: phone
            ? []
            : ['[data-day-tile]', '[data-day-meeting]', '[data-day-focus] button', '[data-due-today] a'],
        },
        shot: phone ? 'your-day-phone.png' : 'your-day.png',
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          await page.locator('[data-day-tile]').click()
          await page.locator('[data-day-focus]').waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      // The Inbox, from the bell in the dock (in the sheet on a phone): Sound check's reminder with
      // Join, Leo's declines with their reasons, the invites, the move and the cancel.
      const openInbox = async (page) => {
        if (phone) {
          await page.getByRole('button', { name: /Channels and rooms/ }).click()
          await settle(page, 400)
        }
        await page.locator('[data-inbox-bell]').click()
        await page.locator('[data-inbox-item="meeting.soon"]').first().waitFor({ timeout: 25000 })
        await settle(page, 300)
      }
      await screen('inbox', viewport, {
        who: alex,
        path: calendarPath,
        check: { hover: phone ? [] : ['[data-inbox-item] > button', '[data-panel=inbox] header button'] },
        shot: phone ? 'inbox-phone.png' : 'inbox.png',
        setup: async (page) => {
          await openInbox(page)
          return '[data-panel=inbox]'
        },
      })
      await screen('inbox all read', viewport, {
        who: alex,
        path: calendarPath,
        shot: phone ? undefined : 'inbox-read.png',
        setup: async (page) => {
          // Read on this page only: the server keeps them unread for the next screens and sizes.
          await page.route('**/me/inbox/read', (route) =>
            route.fulfill({ status: 200, contentType: 'application/json', body: '{"ids":[]}' }),
          )
          await openInbox(page)
          await page.getByRole('button', { name: 'Mark all as read' }).click()
          await page.getByRole('heading', { name: 'Earlier' }).waitFor({ timeout: 5000 })
          await settle(page, 300)
          return '[data-panel=inbox]'
        },
      })
      await screen('inbox following', viewport, {
        who: alex,
        path: calendarPath,
        check: { hover: phone ? [] : ['[data-inbox-tab]', '[data-inbox-item] > button'] },
        shot: phone ? 'inbox-following-phone.png' : 'inbox-following.png',
        setup: async (page) => {
          await openInbox(page)
          // Pressed: the Following tab, news about items Alex follows.
          await page.locator('[data-inbox-tab=following]').click()
          await page.locator('[data-inbox-item="task.commented"]').first().waitFor({ timeout: 5000 })
          await settle(page, 300)
          return '[data-panel=inbox]'
        },
      })
      await screen('inbox notification settings', viewport, {
        who: alex,
        path: calendarPath,
        shot: phone ? 'inbox-settings-phone.png' : 'inbox-settings.png',
        setup: async (page) => {
          await openInbox(page)
          await page.getByRole('button', { name: 'Notification settings' }).click()
          await settle(page)
          // Pressed: In Speik off for invites, and quiet hours on.
          await page.getByRole('switch', { name: /Invited to a meeting, in Speik/ }).click()
          await page.getByRole('switch', { name: /Quiet hours/ }).click()
          await settle(page, 400)
          return '[role=dialog]:not([aria-label="Channels and rooms"]):not([data-inbox])'
        },
      })
      // A meeting's one-time room: Bracket draw is live and Alex is not invited (its stage alone,
      // locked, no chat); Warm-up games, to which Alex is invited, starts in 25 minutes.
      {
        const { rooms: weekendRooms } = await alex.get(`/channels/${weekend}/rooms`)
        const meetingRoom = (title) => weekendRooms.find((room) => room.meeting?.title === title)
        for (const [label, title, shot] of [
          ['meeting room (not invited)', 'Bracket draw', 'meeting-locked'],
          ['meeting room (before it opens)', 'Warm-up games', 'meeting-soon'],
        ]) {
          const room = meetingRoom(title)
          if (!room) throw new Error(`No room for the meeting ${title}`)
          await screen(label, viewport, {
            who: alex,
            path: roomPath(weekend, room),
            check: { headers, hover: phone ? [] : ['[data-meeting-row]'] },
            shot: phone ? `${shot}-phone.png` : `${shot}.png`,
            setup: async (page) => {
              await page.locator('[data-meeting-gate]').waitFor({ timeout: 5000 })
              await settle(page, 300)
            },
          })
        }
        // Pressed: Ask to join, then the words while waiting.
        await screen('meeting room (asked to join)', viewport, {
          who: alex,
          path: roomPath(weekend, meetingRoom('Bracket draw')),
          check: { headers },
          shot: phone ? undefined : 'meeting-asked.png',
          setup: async (page) => {
            await page.getByRole('button', { name: /Ask (to join|again)/ }).click()
            await page.getByText(/to let you in/).waitFor({ timeout: 5000 })
            await settle(page, 300)
          },
        })
        // Alex's own Standup: who has not come (Leo's decline opened for its reason), and Bart
        // knocking, with Alex's card to answer.
        const standup = meetingRoom('Standup')
        if (!standup) throw new Error('No room for the meeting Standup')
        if (!phone)
          await screen('meeting room (who has not come)', viewport, {
            who: alex,
            path: roomPath(weekend, standup),
            check: { headers },
            shot: 'meeting-absent.png',
            setup: async (page) => {
              await page.locator('[data-meeting-absent]').getByRole('button', { name: /Leo/ }).click()
              await page.getByText('At the dentist').waitFor({ timeout: 5000 })
              await settle(page, 300)
            },
          })
        await screen('meeting room (someone asks to join)', viewport, {
          who: alex,
          path: roomPath(weekend, standup),
          check: { headers },
          shot: phone ? 'meeting-knock-phone.png' : 'meeting-knock.png',
          setup: async (page) => {
            await page.locator('[data-room-stage]').first().waitFor({ timeout: 5000 })
            await settle(page, 500)
            // A knock left from the last size is cleared first: a second one would be taken quietly.
            await alex
              .put(`/meetings/${standupId}/knocks/${data.bart.user.id}`, { letIn: false })
              .catch(() => {})
            await data.bart.post(`/meetings/${standupId}/knock`)
            await page.locator('[data-knock]').waitFor({ timeout: 5000 })
            await settle(page, 400)
            return '[data-knock]'
          },
        })
      }
      if (!phone) {
        await screen('calendar meeting picked', viewport, {
          who: alex,
          path: calendarPath,
          check: { headers },
          shot: 'calendar-meeting.png',
          setup: async (page) => {
            await page
              .locator('[data-meeting][data-state=live]')
              .first()
              .click({ position: { x: 8, y: 8 } })
            await page.locator('[data-panel=meeting]').waitFor({ timeout: 5000 })
            await settle(page, 300)
          },
        })
        // Answers: my own meeting with a decline and its reason; an invite, Decline pressed.
        await screen('calendar my meeting with answers', viewport, {
          who: alex,
          path: calendarPath,
          check: { headers },
          shot: 'calendar-answers.png',
          setup: async (page) => {
            await page.getByRole('button', { name: /^Stream setup/ }).click()
            await page.getByText('Work runs late').waitFor({ timeout: 5000 })
            await settle(page, 300)
          },
        })
        await screen('calendar decline with a reason', viewport, {
          who: alex,
          path: calendarPath,
          check: { headers },
          shot: 'calendar-decline.png',
          setup: async (page) => {
            await page
              .getByRole('button', { name: /^Check-in/ })
              .first()
              .click()
            await page.locator('[data-panel=meeting]').getByRole('button', { name: 'Decline' }).click()
            await page.getByRole('textbox', { name: 'Reason (optional)' }).fill('Away that morning.')
            await settle(page, 300)
          },
        })
        // After a meeting: how it ran, then its chat, kept to read.
        await screen('calendar after a meeting', viewport, {
          who: alex,
          path: calendarPath,
          check: { headers },
          shot: 'calendar-after.png',
          setup: async (page) => {
            await page.getByRole('button', { name: /^Retro/ }).click({ position: { x: 8, y: 8 } })
            await page.locator('[data-meeting-after]').waitFor({ timeout: 5000 })
            await settle(page, 300)
          },
        })
        // The Retro's tasks: one made from its notes, one put on it.
        await screen('calendar meeting tasks', viewport, {
          who: alex,
          path: calendarPath,
          check: { headers, hover: ['[data-meeting-tasks] a'] },
          shot: 'calendar-meeting-tasks.png',
          setup: async (page) => {
            await page.getByRole('button', { name: /^Retro/ }).click({ position: { x: 8, y: 8 } })
            const tasks = page.locator('[data-meeting-tasks]')
            await tasks.locator('a').first().waitFor({ timeout: 5000 })
            await tasks.scrollIntoViewIfNeeded()
            await settle(page, 300)
          },
        })
        await screen('calendar meeting chat kept', viewport, {
          who: alex,
          path: calendarPath,
          check: { headers },
          shot: 'calendar-after-chat.png',
          setup: async (page) => {
            await page.getByRole('button', { name: /^Retro/ }).click({ position: { x: 8, y: 8 } })
            await page.getByRole('button', { name: 'Read the chat' }).click()
            await page.getByText('Agreed. I will update').waitFor({ timeout: 5000 })
            await settle(page, 300)
          },
        })
        // A repeating meeting of Alex's: Save and Cancel ask "this one, or this and following?".
        for (const [label, press] of [
          [
            'calendar repeating meeting (change which)',
            async (page) => {
              await page.getByRole('button', { name: 'Edit meeting' }).click()
              await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
            },
          ],
          [
            'calendar repeating meeting (cancel which)',
            async (page) => {
              await page.getByRole('button', { name: 'Meeting options' }).click()
              await page.getByRole('menuitem', { name: 'Cancel meeting' }).click()
            },
          ],
        ])
          await screen(label, viewport, {
            who: alex,
            path: calendarPath,
            shot: label.includes('change') ? 'calendar-repeat-scope.png' : 'calendar-repeat-cancel.png',
            pointer: '[data-scope=following]',
            setup: async (page) => {
              await page
                .getByRole('button', { name: /^Stream setup/ })
                .first()
                .click()
              await page.locator('[data-repeat-line]').waitFor({ timeout: 5000 })
              await press(page)
              await page.locator('[data-scope-choices]').waitFor({ timeout: 5000 })
              await settle(page)
              return '[role=alertdialog]'
            },
          })
        // Pressed: the other week (Today appears) and back.
        await screen('calendar next week', viewport, {
          who: alex,
          path: calendarPath,
          check: { headers },
          setup: async (page) => {
            await page.getByRole('button', { name: 'Next week' }).click()
            await page.getByRole('button', { name: 'Today' }).waitFor({ timeout: 5000 })
            await settle(page, 300)
          },
        })
      }
      for (const [label, open] of [
        ['new meeting dialog', (page) => page.keyboard.press('n')],
        [
          'new meeting dialog (people picked)',
          async (page) => {
            await page.getByRole('button', { name: /New meeting/ }).click()
            await page.getByRole('dialog').locator('label:has(input[type=checkbox])').first().click()
          },
        ],
        [
          'new meeting dialog (repeating)',
          async (page) => {
            await page.getByRole('button', { name: /New meeting/ }).click()
            await page.getByRole('combobox', { name: 'Repeat' }).selectOption('week')
            await page.getByLabel('Repeat until (optional)').waitFor({ timeout: 5000 })
          },
        ],
      ])
        await screen(label, viewport, {
          who: alex,
          path: calendarPath,
          setup: async (page) => {
            await page.locator('[data-panel=calendar]').waitFor({ timeout: 5000 })
            if (phone) await page.getByRole('button', { name: /New meeting/ }).click()
            else await open(page)
            if (phone && label.includes('picked'))
              await page.getByRole('dialog').locator('label:has(input[type=checkbox])').first().click()
            if (phone && label.includes('repeating'))
              await page.getByRole('combobox', { name: 'Repeat' }).selectOption('week')
            await settle(page)
            return '[role=dialog]'
          },
        })
      // Tasks: Tournament's list, one item's page, the one-line create with its chips picked from
      // the words, an item's status menu open, and the new project dialog (Maya, the owner).
      const tasksPath = `/c/${weekend}/tasks`
      await screen('tasks board', viewport, {
        who: alex,
        path: `${tasksPath}?view=board`,
        check: { headers, hover: phone ? [] : ['[data-tool]', '[data-card]', '[data-views] button'] },
        shot: phone ? 'tasks-board-phone.png' : 'tasks-board.png',
        setup: async (page) => {
          await page.locator('[data-card]').first().waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      if (!phone)
        await screen('tasks board dragging', viewport, {
          who: alex,
          path: `${tasksPath}?view=board`,
          shot: 'tasks-board-drag.png',
          setup: async (page) => {
            // Pressed: CUP-7 picked up and held over the top of In review.
            const card = page.locator('[data-card="CUP-7"]')
            await card.waitFor({ timeout: 5000 })
            const transfer = await page.evaluateHandle(() => new DataTransfer())
            await card.dispatchEvent('dragstart', { dataTransfer: transfer })
            const target = page.locator('[data-column="In review"] li').first()
            const box = await target.boundingBox()
            await target.dispatchEvent('dragover', {
              dataTransfer: transfer,
              clientX: box.x + 20,
              clientY: box.y + 4,
            })
            await settle(page, 300)
          },
        })
      if (!phone) {
        // Dropped: CUP-7 lands at the top of In review and stays there after a reload; then it
        // goes back to To do for the next sizes.
        await screen('tasks board drop', viewport, {
          who: alex,
          path: `${tasksPath}?view=board`,
          setup: async (page) => {
            const card = page.locator('[data-card="CUP-7"]')
            await card.waitFor({ timeout: 5000 })
            const transfer = await page.evaluateHandle(() => new DataTransfer())
            await card.dispatchEvent('dragstart', { dataTransfer: transfer })
            const target = page.locator('[data-column="In review"] li').first()
            const box = await target.boundingBox()
            await target.dispatchEvent('dragover', {
              dataTransfer: transfer,
              clientX: box.x + 20,
              clientY: box.y + 4,
            })
            await target.dispatchEvent('drop', {
              dataTransfer: transfer,
              clientX: box.x + 20,
              clientY: box.y + 4,
            })
            await page.waitForResponse(
              (response) => response.url().includes('/items/') && response.request().method() === 'PATCH',
            )
            await page.reload()
            await page
              .locator('[data-column="In review"] li')
              .first()
              .locator('[data-card="CUP-7"]')
              .waitFor({ timeout: 5000 })
          },
        })
        const { item: moved } = await maya.get(`/channels/${weekend}/items/CUP-7`)
        const { projects } = await maya.get(`/channels/${weekend}/projects`)
        const cup = projects.find((each) => each.key === 'CUP')
        await maya.patch(`/items/${moved.id}`, { statusId: cup.statuses[0].id, rank: 7 })
      }
      await screen('tasks board limit menu', viewport, {
        who: maya,
        path: `${tasksPath}?view=board`,
        check: { hover: ['[role=menu] [role=menuitem]'] },
        shot: phone ? undefined : 'tasks-limit-menu.png',
        setup: async (page) => {
          await page.getByRole('button', { name: 'Limit for In progress' }).click()
          await page.getByRole('menu').waitFor({ timeout: 5000 })
          await settle(page, 300)
          return '[role=menu]'
        },
      })
      await screen('tasks backlog', viewport, {
        who: maya,
        path: `${tasksPath}?view=backlog`,
        check: { headers, hover: phone ? [] : ['[data-item]', '[data-section] header button'] },
        shot: phone ? 'tasks-backlog-phone.png' : 'tasks-backlog.png',
        setup: async (page) => {
          await page.locator('[data-section="Backlog"]').waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      await screen('tasks start sprint', viewport, {
        who: maya,
        path: `${tasksPath}?view=backlog&project=${data.leagueId}`,
        shot: phone ? 'tasks-start-sprint-phone.png' : 'tasks-start-sprint.png',
        setup: async (page) => {
          await page.getByRole('button', { name: 'Start sprint' }).click()
          await page.locator('[data-capacity]').waitFor({ timeout: 5000 })
          // Pressed: one week.
          await page.getByRole('dialog').locator('label', { hasText: '1 week' }).click()
          await settle(page)
          return '[role=dialog]'
        },
      })
      await screen('tasks finish sprint', viewport, {
        who: maya,
        path: `${tasksPath}?view=board`,
        shot: phone ? undefined : 'tasks-finish-sprint.png',
        setup: async (page) => {
          await page.getByRole('button', { name: 'Finish sprint' }).click()
          await page.getByRole('dialog').waitFor({ timeout: 5000 })
          await settle(page)
          return '[role=dialog]'
        },
      })
      await screen('tasks list', viewport, {
        who: alex,
        path: `${tasksPath}?view=list`,
        check: { headers, hover: phone ? [] : ['[data-tool]', '[data-item]'] },
        shot: phone ? 'tasks-list-phone.png' : 'tasks-list.png',
        setup: async (page) => {
          await page.locator('[data-item]').first().waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      // Speed (desktop): quick peek from the list with Space, a field opened by its letter, a cell
      // edited in place, and bulk edit with three rows picked by X.
      if (!phone) {
        const listReady = async (page) => {
          await page.locator('[data-item]').first().waitFor({ timeout: 5000 })
          await settle(page, 200)
        }
        const peek = async (page) => {
          await listReady(page)
          await page.locator(`[data-item="${firstItemKey}"] [data-row-open]`).focus()
          await page.keyboard.press('Space')
          await page.locator('[data-peek]').waitFor({ timeout: 5000 })
          await settle(page, 300)
        }
        await screen('task quick peek', viewport, {
          who: alex,
          path: `${tasksPath}?view=list`,
          shot: 'tasks-peek.png',
          setup: async (page) => {
            await peek(page)
            return '[role=dialog]'
          },
        })
        await screen('task quick peek walked (pressed)', viewport, {
          who: alex,
          path: `${tasksPath}?view=list`,
          setup: async (page) => {
            await peek(page)
            await page.keyboard.press('j')
            await settle(page, 300)
            return '[role=dialog]'
          },
        })
        await screen('task quick peek field (pressed)', viewport, {
          who: alex,
          path: `${tasksPath}?view=list`,
          check: { hover: ['[role=menu] [role=menuitem]'] },
          shot: 'tasks-peek-field.png',
          setup: async (page) => {
            await peek(page)
            await page.keyboard.press('a')
            await page.getByRole('menu').waitFor({ timeout: 5000 })
            await settle(page, 300)
            return '[role=menu]'
          },
        })
        await screen('task list cell edit (pressed)', viewport, {
          who: alex,
          path: `${tasksPath}?view=list`,
          check: { hover: ['[role=menu] [role=menuitem]'] },
          shot: 'tasks-list-edit.png',
          setup: async (page) => {
            await listReady(page)
            await page
              .locator('[data-item]')
              .nth(1)
              .getByRole('button', { name: /^Priority of/ })
              .click()
            await page.getByRole('menu').waitFor({ timeout: 5000 })
            await settle(page, 300)
            return '[role=menu]'
          },
        })
        await screen('task bulk edit (pressed)', viewport, {
          who: alex,
          path: `${tasksPath}?view=list`,
          check: { hover: ['[data-bulk-bar] button', '[data-item] label'] },
          shot: 'tasks-bulk.png',
          setup: async (page) => {
            await listReady(page)
            for (const index of [2, 3, 5]) {
              await page.locator('[data-item]').nth(index).locator('[data-row-open]').focus()
              await page.keyboard.press('x')
            }
            await page.locator('[data-bulk-bar]').waitFor({ timeout: 5000 })
            await page.locator('[data-bulk-bar]').getByRole('button', { name: 'Status' }).click()
            await page.getByRole('menu').waitFor({ timeout: 5000 })
            await settle(page, 300)
            return '[role=menu]'
          },
        })
        await screen('task bulk bar', viewport, {
          who: alex,
          path: `${tasksPath}?view=list`,
          check: { hover: ['[data-bulk-bar] button'] },
          setup: async (page) => {
            await listReady(page)
            await page.locator('[data-item]').first().locator('label').click()
            await page.locator('[data-bulk-bar]').waitFor({ timeout: 5000 })
            await settle(page, 300)
          },
        })
        await screen('task quick peek on the board', viewport, {
          who: alex,
          path: `${tasksPath}?view=board`,
          setup: async (page) => {
            await page.locator('[data-card]').first().waitFor({ timeout: 5000 })
            await page.locator('[data-card]').first().focus()
            await page.keyboard.press('Space')
            await page.locator('[data-peek]').waitFor({ timeout: 5000 })
            await settle(page, 300)
            return '[role=dialog]'
          },
        })
      }
      // Filters and saved views: words lit in the titles, a priority picked, the count; the Filter
      // menu with Alex's saved view; Save as a view; and the columns, with two added on this page.
      const filterTo = async (page) => {
        await page.locator('[data-item]').first().waitFor({ timeout: 5000 })
        await page.getByRole('searchbox', { name: 'Search items' }).fill('bracket')
        await page.locator('[data-filter-open]').click()
        await page.locator('[data-filter-menu]').waitFor({ timeout: 5000 })
        await page.locator('[data-filter-menu]').getByRole('button', { name: 'Highest' }).click()
        await page.locator('[data-filter-menu]').getByRole('button', { name: 'High', exact: true }).click()
        await settle(page, 200)
      }
      await screen('tasks filtered', viewport, {
        who: alex,
        path: `${tasksPath}?view=list`,
        check: { headers, hover: phone ? [] : ['[data-filter-chip] button', '[data-filter-bar] button'] },
        shot: phone ? 'tasks-filtered-phone.png' : 'tasks-filtered.png',
        setup: async (page) => {
          await filterTo(page)
          await page.keyboard.press('Escape')
          await page.locator('[data-filter-menu]').waitFor({ state: 'hidden', timeout: 5000 })
          await settle(page, 300)
        },
      })
      await screen('tasks filter menu (pressed)', viewport, {
        who: alex,
        path: `${tasksPath}?view=list`,
        check: { hover: ['[data-filter-menu] button'] },
        shot: phone ? 'tasks-filter-menu-phone.png' : 'tasks-filter-menu.png',
        setup: async (page) => {
          await filterTo(page)
          await settle(page, 300)
          return '[data-filter-menu]'
        },
      })
      await screen('tasks save view (pressed)', viewport, {
        who: alex,
        path: `${tasksPath}?view=list`,
        setup: async (page) => {
          await filterTo(page)
          await page.locator('[data-save-view]').click()
          await page.getByRole('textbox', { name: 'View name' }).fill('Bracket fixes')
          await settle(page, 300)
          return '[data-filter-menu]'
        },
      })
      await screen('tasks saved view on (pressed)', viewport, {
        who: alex,
        path: `${tasksPath}?view=list`,
        setup: async (page) => {
          await page.locator('[data-item]').first().waitFor({ timeout: 5000 })
          await page.locator('[data-filter-open]').click()
          await page
            .locator('[data-saved-view]')
            .getByRole('button', { name: 'Urgent bugs', exact: true })
            .click()
          await settle(page, 300)
          return '[data-filter-menu]'
        },
      })
      if (!phone) {
        await screen('tasks columns menu', viewport, {
          who: alex,
          path: `${tasksPath}?view=list`,
          check: { hover: ['[data-columns-menu] button'] },
          shot: 'tasks-columns.png',
          setup: async (page) => {
            await page.locator('[data-item]').first().waitFor({ timeout: 5000 })
            await page.locator('[data-columns-open]').click()
            await page.locator('[data-columns-menu]').waitFor({ timeout: 5000 })
            await settle(page, 300)
            return '[data-columns-menu]'
          },
        })
        await screen('tasks columns added (pressed)', viewport, {
          who: alex,
          path: `${tasksPath}?view=list`,
          shot: 'tasks-columns-added.png',
          setup: async (page) => {
            // Added on this page only: the server keeps Alex's columns as they were for the next sizes.
            await page.route('**/columns', (route) =>
              route.request().method() === 'PUT'
                ? route.fulfill({
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify({
                      columns: JSON.parse(route.request().postData() ?? '{}').columns,
                      own: true,
                      projectDefault: ['flow', 'priority', 'points', 'assignee'],
                    }),
                  })
                : route.continue(),
            )
            await page.locator('[data-item]').first().waitFor({ timeout: 5000 })
            await page.locator('[data-columns-open]').click()
            await page
              .locator('[data-columns-menu]')
              .getByRole('button', { name: /Due date/ })
              .click()
            await page
              .locator('[data-columns-menu]')
              .getByRole('button', { name: /Sprint/ })
              .click()
            await page.keyboard.press('Escape')
            await settle(page, 400)
          },
        })
      }
      await screen('task item page', viewport, {
        who: alex,
        path: `${tasksPath}/${firstItemKey}`,
        check: { headers, hover: phone ? [] : ['[data-item-details] button'] },
        shot: phone ? 'tasks-item-phone.png' : 'tasks-item.png',
        setup: async (page) => {
          await page.locator('[data-item-details]').waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      // An epic's page: its points done, the bar by status and the tree, Book the server opened to
      // show its sub-tasks (pressed).
      await screen('task epic page', viewport, {
        who: alex,
        path: `${tasksPath}/${data.epicKey}`,
        check: { headers, hover: phone ? [] : ['[data-family-row]', '[data-epic-tree] button'] },
        shot: phone ? 'tasks-epic-phone.png' : 'tasks-epic.png',
        setup: async (page) => {
          await page.locator('[data-epic-tree]').waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      await screen('task epic tree open (pressed)', viewport, {
        who: alex,
        path: `${tasksPath}/${data.epicKey}`,
        shot: phone ? undefined : 'tasks-epic-open.png',
        setup: async (page) => {
          await page.locator('[data-epic-tree] button[aria-expanded]').first().click()
          await page.locator('[data-epic-tree] li li').first().waitFor({ timeout: 5000 })
          // Nothing cut in half at the bottom edge: the links under the tree in full.
          await page.locator('[data-links]').scrollIntoViewIfNeeded()
          await settle(page, 300)
        },
      })
      await screen('task epic picker (pressed)', viewport, {
        who: alex,
        path: `${tasksPath}/${firstItemKey}`,
        shot: phone ? undefined : 'tasks-epic-picker.png',
        setup: async (page) => {
          await page.getByRole('button', { name: /^Epic:/ }).click()
          await page.locator('[role=menu]').waitFor({ timeout: 5000 })
          await settle(page, 300)
          return '[role=menu]'
        },
      })
      await screen('task sub-tasks', viewport, {
        who: alex,
        path: `${tasksPath}/${firstItemKey}`,
        check: { hover: phone ? [] : ['[data-family-row]', '[data-item-parent]'] },
        shot: phone ? 'tasks-subtasks-phone.png' : 'tasks-subtasks.png',
        setup: async (page) => {
          await page.locator('[data-subtasks]').scrollIntoViewIfNeeded()
          await page.locator('[data-subtasks] input').fill('Test the server with ten players')
          await settle(page, 300)
        },
      })
      if (!phone)
        await screen('tasks board lanes by epic (pressed)', viewport, {
          who: alex,
          path: `${tasksPath}?view=board`,
          check: { headers, hover: ['[data-lane] h3 button', '[data-card]'] },
          shot: 'tasks-board-lanes.png',
          setup: async (page) => {
            await page.getByRole('button', { name: 'Lanes by epic' }).click()
            await page.locator('[data-lanes]').waitFor({ timeout: 5000 })
            await settle(page, 300)
          },
        })
      // An item that waits: the banner, the chain from the bracket bug to the check-in page, the
      // links; then L pressed with words typed to find the item to link.
      await screen('task links', viewport, {
        who: alex,
        path: `${tasksPath}/${data.linkedKey}`,
        check: {
          headers,
          hover: phone
            ? []
            : ['[data-waiting-banner] a', '[data-chain] a', '[data-link-row] a', '[data-link-row] button'],
        },
        shot: phone ? 'tasks-links-phone.png' : 'tasks-links.png',
        setup: async (page) => {
          await page.locator('[data-link-row]').first().waitFor({ timeout: 5000 })
          await page.locator('[data-links]').scrollIntoViewIfNeeded()
          await settle(page, 300)
        },
      })
      await screen('task link an item (pressed)', viewport, {
        who: alex,
        path: `${tasksPath}/${data.linkedKey}`,
        shot: phone ? undefined : 'tasks-link-form.png',
        setup: async (page) => {
          await page.locator('[data-link-row]').first().waitFor({ timeout: 5000 })
          await page.keyboard.press('l')
          await page.locator('[data-link-form] input').fill('rules')
          await page.locator('[data-link-form]').scrollIntoViewIfNeeded()
          await settle(page, 300)
        },
      })
      // The project's own flow, as Maya (an admin) sees it: the path, the three parts, In review
      // picked in the editor; then a new status added (In test) with a move, so the draft bar shows.
      const flowPath = `${tasksPath}/projects/${data.cupProjectId}/flow`
      const openFlow = async (page) => {
        await page.locator('[data-flow-row]').first().waitFor({ timeout: 5000 })
        await settle(page, 300)
      }
      await screen('task workflow', viewport, {
        who: maya,
        path: flowPath,
        check: {
          headers,
          hover: phone ? [] : ['[data-flow-path] button', '[data-flow-row] button', '[data-flow-add]'],
        },
        shot: phone ? 'tasks-flow-phone.png' : 'tasks-flow.png',
        setup: openFlow,
      })
      await screen('task workflow status picked', viewport, {
        who: maya,
        path: flowPath,
        check: { headers, hover: phone ? [] : ['[data-flow-editor] label', '[data-flow-moves] button'] },
        shot: phone ? undefined : 'tasks-flow-status.png',
        setup: async (page) => {
          await openFlow(page)
          await page.locator('[data-flow-row="In review"] button[aria-pressed]').click()
          await settle(page, 200)
        },
      })
      await screen('task workflow draft (pressed)', viewport, {
        who: maya,
        path: flowPath,
        check: { headers, hover: phone ? [] : ['[data-flow-draft] button'] },
        shot: phone ? 'tasks-flow-draft-phone.png' : 'tasks-flow-draft.png',
        setup: async (page) => {
          await openFlow(page)
          await page.locator('[data-flow-add]').click()
          const name = page.locator('[data-flow-editor] input:not([type])').first()
          await name.fill('In test')
          await page.locator('[data-flow-editor] label[title="flask"]').click()
          await page.getByRole('button', { name: 'Add a status it can move to' }).click()
          await page.getByRole('menuitem', { name: 'Done' }).click()
          await page.locator('[data-flow-draft]').scrollIntoViewIfNeeded()
          await settle(page, 300)
        },
      })
      // The same flow as a graph: first as it is (every status moves anywhere), then with arrows
      // drawn by dragging from each card's dot, and one arrow picked beside it.
      const drawArrow = async (page, from, to) => {
        const handle = page.locator(`[data-flow-node="${from}"] [data-flow-handle]`)
        const card = page.locator(`[data-flow-node="${to}"] button[aria-pressed]`)
        const a = await handle.boundingBox()
        const b = await card.boundingBox()
        await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
        await page.mouse.down()
        await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2 + 10, { steps: 4 })
        await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 })
        await page.mouse.up()
      }
      const openGraph = async (page) => {
        await page.locator('[data-flow-node]').first().waitFor({ timeout: 5000 })
        await settle(page, 300)
      }
      await screen('task workflow graph', viewport, {
        who: maya,
        path: `${flowPath}?view=graph`,
        check: {
          headers,
          hover: phone ? [] : ['[data-flow-node] button', '[data-flow-tools] button', '[data-flow-view]'],
        },
        shot: phone ? 'tasks-flow-graph-phone.png' : 'tasks-flow-graph.png',
        setup: openGraph,
      })
      if (!phone)
        await screen('task workflow graph drawn (pressed)', viewport, {
          who: maya,
          path: `${flowPath}?view=graph`,
          check: { headers, hover: ['[data-flow-arrow-editor] button'] },
          shot: 'tasks-flow-graph-drawn.png',
          setup: async (page) => {
            await openGraph(page)
            await drawArrow(page, 'To do', 'In progress')
            await drawArrow(page, 'In progress', 'In review')
            await drawArrow(page, 'In review', 'Done')
            await drawArrow(page, 'In review', 'In progress')
            await drawArrow(page, 'Done', 'To do')
            await page.locator('[data-flow-arrow-editor]').waitFor({ timeout: 5000 })
            await page.locator('[data-flow-draft]').waitFor({ timeout: 5000 })
            await settle(page, 300)
          },
        })
      // The item's conversation: the waiting strip (Maya's question to Alex, Leo's answered one),
      // Leo's note with its code block, a reply, and the box at the bottom.
      const openComments = async (page) => {
        await page.locator('[data-item-activity] [data-comment]').first().waitFor({ timeout: 5000 })
        await settle(page, 300)
      }
      await screen('task comments', viewport, {
        who: alex,
        path: `${tasksPath}/${firstItemKey}`,
        check: {
          hover: phone ? [] : ['[data-comment] button', '[data-ask] button', '[data-activity-view]'],
        },
        shot: phone ? 'tasks-comments-phone.png' : 'tasks-comments.png',
        setup: async (page) => {
          await openComments(page)
          await page.locator('[data-item-activity]').scrollIntoViewIfNeeded()
          await settle(page, 300)
        },
      })
      // Tasks in chat: Leo's message shows the task Alex made from it, Maya's names two keys and
      // their live cards sit under it. Then Make a task pressed on Leo's message.
      const planning = roomPath(weekend, rooms.longRoom)
      await screen('task cards in chat', viewport, {
        who: alex,
        path: planning,
        check: { headers, hover: phone ? [] : ['[data-task-chip]', '[data-task-card]'] },
        shot: phone ? 'tasks-chat-phone.png' : 'tasks-chat.png',
        setup: async (page) => {
          await page.locator('[data-task-card]').first().waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      await screen('task from a message (pressed)', viewport, {
        who: alex,
        path: planning,
        shot: phone ? 'tasks-from-message-phone.png' : 'tasks-from-message.png',
        setup: async (page) => {
          const leo = page.locator('[data-message]').filter({ hasText: 'The referee lost voice' })
          await leo.waitFor({ timeout: 5000 })
          if (phone) await leo.click({ position: { x: 60, y: 10 } })
          else await leo.hover()
          await page.getByRole('button', { name: 'Make a task (T)' }).click()
          await page.getByRole('dialog').waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      await screen('task comment asking (pressed)', viewport, {
        who: alex,
        path: `${tasksPath}/${firstItemKey}`,
        shot: phone ? 'tasks-ask-phone.png' : 'tasks-ask.png',
        setup: async (page) => {
          await openComments(page)
          // Typed with a name picked from the @ list, then "Ask Maya for input" pressed.
          const box = page.locator('[data-comment-box]').last()
          const field = box.getByRole('combobox')
          await field.click()
          await field.pressSequentially('Done, 16 it is. @Ma', { delay: 10 })
          await page.getByRole('option', { name: /Maya/ }).first().click()
          await field.pressSequentially('can you post it in the rules?', { delay: 5 })
          await box.locator('[data-ask-toggle]').click()
          await settle(page, 300)
        },
      })
      await screen('task reply box', viewport, {
        who: alex,
        path: `${tasksPath}/${firstItemKey}`,
        shot: phone ? undefined : 'tasks-reply.png',
        setup: async (page) => {
          await openComments(page)
          await page.locator('[data-comment]').first().getByRole('button', { name: 'Reply' }).click()
          await page.locator('[data-thread] [data-comment-box]').waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      await screen('task history', viewport, {
        who: alex,
        path: `${tasksPath}/${firstItemKey}`,
        shot: phone ? 'tasks-history-phone.png' : 'tasks-history.png',
        setup: async (page) => {
          await openComments(page)
          await page.locator('[data-activity-view=all]').click()
          await page.locator('[data-history]').first().waitFor({ timeout: 5000 })
          await page.locator('[data-item-activity]').scrollIntoViewIfNeeded()
          await settle(page, 300)
        },
      })
      await screen('task unfollowed (pressed)', viewport, {
        who: alex,
        path: `${tasksPath}/${firstItemKey}`,
        setup: async (page) => {
          await openComments(page)
          // Pressed on this page only: the server keeps Alex following for the next sizes.
          await page.route('**/follow', (route) =>
            route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ followers: [maya.user.id, data.leo.user.id] }),
            }),
          )
          await page.locator('[data-follow=on]').click()
          await page.locator('[data-follow=off]').waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      await screen('task status menu', viewport, {
        who: alex,
        path: `${tasksPath}/${firstItemKey}`,
        check: { hover: ['[role=menu] [role=menuitem], [role=menu] [role=menuitemradio]'] },
        shot: phone ? undefined : 'tasks-status-menu.png',
        setup: async (page) => {
          await page.getByRole('button', { name: /^Status:/ }).click()
          await page.getByRole('menu').waitFor({ timeout: 5000 })
          await settle(page, 300)
          return '[role=menu]'
        },
      })
      await screen('task create (typed)', viewport, {
        who: alex,
        path: `${tasksPath}?view=list`,
        shot: phone ? 'tasks-create-phone.png' : 'tasks-create.png',
        setup: async (page) => {
          await page.locator('[data-item]').first().waitFor({ timeout: 5000 })
          await page.getByRole('button', { name: /New item/ }).click()
          await page.getByRole('dialog').waitFor({ timeout: 5000 })
          await page.getByRole('dialog').locator('label', { hasText: 'Bug' }).click()
          await page
            .getByRole('dialog')
            .getByRole('textbox')
            .first()
            .fill('Scoreboard freezes after overtime @maya !high friday')
          await settle(page)
          return '[role=dialog]'
        },
      })
      await screen('task new project', viewport, {
        who: maya,
        path: `${tasksPath}?view=list`,
        shot: phone ? undefined : 'tasks-new-project.png',
        setup: async (page) => {
          await page.locator('[data-item]').first().waitFor({ timeout: 5000 })
          await page.getByRole('button', { name: /^Project:/ }).click()
          await page.getByRole('menuitem', { name: 'New project…' }).click()
          await page.getByRole('dialog').getByRole('textbox').first().fill('Summer league')
          await settle(page)
          return '[role=dialog]'
        },
      })
      if (phone)
        await screen('calendar and tasks rows (phone sheet)', viewport, {
          who: alex,
          path: calendarPath,
          check: { hover: [] },
          setup: async (page) => {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
            return '[role=dialog][aria-label="Channels and rooms"]'
          },
        })
      await screen('quick switcher', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { hover: ['[role=dialog] [role=option]'] },
        setup: async (page) => {
          await page.keyboard.press('Control+k')
          const field = page.getByRole('combobox', { name: 'Room or channel name' })
          await field.waitFor({ timeout: 5000 })
          await settle(page)
          await field.pressSequentially('o')
          await field.press('ArrowDown')
          await settle(page, 300)
          return '[role=dialog]'
        },
      })
      await screen('rename room dialog', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        setup: async (page) => {
          await page.getByRole('button', { name: 'Room options' }).click()
          await page.getByRole('menuitem', { name: 'Rename room' }).click()
          await settle(page)
          return '[role=dialog]'
        },
      })
      if (!phone)
        await screen('new room dialog', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          check: { hover: ['[role=dialog] label'] },
          setup: async (page) => {
            await page.locator('[data-panel=rooms] [data-row]', { hasText: 'Add room' }).click()
            await settle(page)
            // The second type picked, so its pressed state is measured too.
            await page.locator('[role=dialog] label', { hasText: 'Chat only' }).click()
            await settle(page, 300)
            return '[role=dialog]'
          },
        })
      await screen('add channel dialog', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          await page.getByRole('button', { name: 'Create or join a channel' }).click()
          await settle(page)
          await page.getByPlaceholder('Paste an invite link').fill('nope')
          await page.getByRole('button', { name: 'Join', exact: true }).click()
          await settle(page, 300)
          return '[role=dialog]:not([aria-label="Channels and rooms"])'
        },
      })
      // New channel, its second page: Work or Friends, with Work picked (pressed).
      await screen('add channel kind', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        shot: phone ? 'channel-kind-phone.png' : 'channel-kind.png',
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          await page.getByRole('button', { name: 'Create or join a channel' }).click()
          await settle(page)
          await page.getByPlaceholder('Channel name').fill('Atlas team')
          await page.getByRole('button', { name: 'Next', exact: true }).click()
          await page.locator('[data-kind-picker]').waitFor({ timeout: 5000 })
          await page.locator('[data-kind="work"]').click()
          await settle(page, 300)
          return '[role=dialog]:not([aria-label="Channels and rooms"])'
        },
      })
      // Alex has no work profile: a Work channel asks for it on a page of its own, once.
      await screen('add channel work profile', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        shot: phone ? 'work-profile-phone.png' : 'work-profile.png',
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          await page.getByRole('button', { name: 'Create or join a channel' }).click()
          await settle(page)
          await page.getByPlaceholder('Channel name').fill('Atlas team')
          await page.getByRole('button', { name: 'Next', exact: true }).click()
          await page.locator('[data-kind="work"]').click()
          await page.getByRole('button', { name: 'Create channel' }).click()
          await page.locator('[data-work-profile]').waitFor({ timeout: 5000 })
          await page.locator('[data-work-field="firstName"]').fill('Alex')
          await page.locator('[data-work-field="lastName"]').fill('Morgan')
          await settle(page, 300)
          return '[role=dialog]:not([aria-label="Channels and rooms"])'
        },
      })
      // A Work channel: real names, and roles under them.
      await screen('work channel members', viewport, {
        who: maya,
        path: roomPath(data.atlas, rooms.atlasRoom),
        shot: phone ? undefined : 'work-members.png',
        setup: async (page) => {
          if (phone) return
          const show = page.getByRole('button', { name: 'Show members' })
          if (await show.count()) await show.first().click()
          await page.locator('[data-panel=members] li', { hasText: 'Leo Martins' }).waitFor({ timeout: 5000 })
          await settle(page, 300)
        },
      })
      // Cards: a Work channel's shows role, work email and local time; a Friends one never does.
      await screen('work member card', viewport, {
        who: maya,
        path: roomPath(data.atlas, rooms.atlasRoom),
        shot: phone ? undefined : 'work-member-card.png',
        setup: async (page) => {
          if (phone) return
          const show = page.getByRole('button', { name: 'Show members' })
          if (await show.count()) await show.first().click()
          await page.getByRole('button', { name: 'Leo Martins’s card' }).click()
          await page.locator('[data-member-card=work]').waitFor({ timeout: 5000 })
          await settle(page, 300)
          return '[data-member-card]'
        },
      })
      await screen('friends member card', viewport, {
        who: alex,
        path: roomPath(friday, rooms.news),
        shot: phone ? undefined : 'friends-member-card.png',
        setup: async (page) => {
          if (phone) return
          const show = page.getByRole('button', { name: 'Show members' })
          if (await show.count()) await show.first().click()
          await page.getByRole('button', { name: 'Maya’s card' }).click()
          await page.locator('[data-member-card=friends]').waitFor({ timeout: 5000 })
          await settle(page, 300)
          return '[data-member-card]'
        },
      })
      // Another address for work: a code goes to it, and the step asks for it.
      await screen('work email code', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        shot: phone ? undefined : 'work-email-code.png',
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          await page.getByRole('button', { name: 'Create or join a channel' }).click()
          await settle(page)
          await page.getByPlaceholder('Channel name').fill('Morgan studio')
          await page.getByRole('button', { name: 'Next', exact: true }).click()
          await page.locator('[data-kind="work"]').click()
          await page.getByRole('button', { name: 'Create channel' }).click()
          await page.locator('[data-work-profile]').waitFor({ timeout: 5000 })
          await page.locator('[data-work-field="firstName"]').fill('Alex')
          await page.locator('[data-work-field="lastName"]').fill('Morgan')
          await page.locator('[data-work-field="email"]').fill('alex@morgan.studio')
          // Answered here, so Alex keeps no profile and the next size asks again.
          const profile = { firstName: 'Alex', lastName: 'Morgan', role: null, timeZone: null, email: null }
          await page.route('**/api/me/work-profile', (route) =>
            route.fulfill({ json: { workProfile: profile } }),
          )
          await page.route('**/api/me/work-email', (route) =>
            route.fulfill({ json: { workProfile: profile, pending: 'alex@morgan.studio', sent: true } }),
          )
          await page.getByRole('button', { name: 'Create channel' }).click()
          await page.locator('[data-work-code]').waitFor({ timeout: 5000 })
          await settle(page, 300)
          return '[role=dialog]:not([aria-label="Channels and rooms"])'
        },
      })
      await screen('work profile card', viewport, {
        who: maya,
        path: roomPath(friday, rooms.gameNight),
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          await page
            .getByRole('button', { name: /profile (menu|and settings)/ })
            .first()
            .click()
          const item = page.getByRole('menuitem', { name: 'Settings' })
          if (await item.count()) await item.click()
          await settle(page)
          await page.getByRole('button', { name: 'Edit', exact: true }).click()
          await page.locator('[data-work-profile]').waitFor({ timeout: 5000 })
          await settle(page, 300)
          return '[role=dialog]:not([aria-label="Channels and rooms"])'
        },
      })
      await screen('settings dialog', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          // Alex is a site admin: the portrait opens a menu with Settings in it.
          await page.getByRole('button', { name: /profile menu/ }).click()
          await page.getByRole('menuitem', { name: 'Settings' }).click()
          await settle(page)
          await page
            .getByRole('switch', { name: 'Push to talk' })
            .click()
            .catch(() => {})
          // The other switch, pressed too: push to talk is audited on, drawings off.
          await page.getByRole('switch', { name: 'Drawings on shared screens' }).click()
          // Pressing it scrolls the list down to it: push to talk's key, the state under check,
          // is brought back to the middle where a short window would cut it.
          await page
            .getByRole('button', { name: 'Change key', exact: true })
            .evaluate((button) => button.scrollIntoView({ block: 'center' }))
          await settle(page, 300)
          return '[role=dialog]:not([aria-label="Channels and rooms"])'
        },
      })
      // Settings' photo row, pressed: Shuffle drew Noor's tile again (Upload photo and Shuffle stay),
      // then a photo uploaded (the row's words change to Change and Remove).
      for (const [label, after] of [
        [
          'settings, profile photo (shuffled)',
          async (page) => {
            await page.getByRole('button', { name: 'Shuffle your colours' }).click()
            await settle(page, 400)
          },
        ],
        [
          'settings, profile photo (uploaded)',
          async (page) => {
            await page
              .locator('[role=dialog] input[type=file]')
              .setInputFiles(fileURLToPath(new URL('./audit/fixtures/photo-coffee.webp', import.meta.url)))
            await page.getByRole('button', { name: 'Remove', exact: true }).waitFor({ timeout: 15000 })
            await settle(page, 400)
          },
        ],
      ]) {
        await screen(label, viewport, {
          who: noor,
          path: roomPath(friday, rooms.study),
          check: {
            hover: ['[role=dialog] button:text-is("Upload photo"), [role=dialog] button:text-is("Change")'],
          },
          setup: async (page) => {
            // Each viewport starts from no photo: the upload screen of the one before leaves one.
            await noor.del('/me/avatar')
            await page.reload()
            await settle(page)
            const dialog = await openSettings(page, phone)
            await after(page)
            return dialog
          },
        })
      }
      // The end of Settings: who is logged in and Log out, apart from Done, under a rule.
      await screen('settings, end of the list', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { hover: ['button:text-is("Log out")'] },
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          await page.getByRole('button', { name: /profile menu/ }).click()
          await page.getByRole('menuitem', { name: 'Settings' }).click()
          await settle(page)
          await page.getByRole('button', { name: 'Log out' }).scrollIntoViewIfNeeded()
          await settle(page, 300)
          return '[role=dialog]:not([aria-label="Channels and rooms"])'
        },
      })
      // Keyboard shortcuts, in their own card from Settings, after use: one key changed (a longer label), one cleared
      // (None, and Reset comes up), and a chip waiting for its key (the line above it changes).
      await screen('shortcuts card, keys changed', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          // Alex is a site admin: the portrait opens a menu with Settings in it.
          await page.getByRole('button', { name: /profile menu/ }).click()
          await page.getByRole('menuitem', { name: 'Settings' }).click()
          await settle(page)
          await page.getByRole('button', { name: 'Change keys' }).click()
          await settle(page)
          const chip = (name) => page.getByRole('button', { name: `Change the key for ${name}` })
          await chip('Full screen').click()
          await page.keyboard.press('Shift+Alt+KeyG')
          await chip('Mute stream sound').click()
          await page.keyboard.press('Backspace')
          await chip('Draw on the screen').click()
          await page.getByRole('button', { name: 'Press the new key for Draw on the screen' }).waitFor()
          await page
            .getByRole('button', { name: 'Reset' })
            .and(page.locator(':enabled'))
            .waitFor({ timeout: 5000 })
          await settle(page, 300)
          return '[data-shortcuts-card]'
        },
      })
      // Done on the shortcuts card goes back to Settings, where it was opened from.
      await screen('settings, back from shortcuts', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        setup: async (page) => {
          const dialog = await openSettings(page, phone)
          await page.getByRole('button', { name: 'Change keys' }).click()
          await page.locator('[data-shortcuts-card]').waitFor({ timeout: 5000 })
          await settle(page)
          await page.locator('[data-shortcuts-card]').getByRole('button', { name: 'Done' }).click()
          await page.locator('[data-shortcuts-card]').waitFor({ state: 'detached', timeout: 5000 })
          await page.getByRole('button', { name: 'Change keys' }).waitFor({ timeout: 5000 })
          await settle(page)
          return dialog
        },
      })
      // The microphone and speaker pickers with a system's long device names: the chosen name on
      // one line in its capsule, then the open list.
      await screen('settings with long device names', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        init: windowsDevices,
        setup: async (page) => {
          const dialog = await openSettings(page, phone)
          await page.getByRole('combobox', { name: 'Speaker' }).scrollIntoViewIfNeeded()
          await settle(page, 300)
          return dialog
        },
      })
      // The theme, after a pick: the swatch ringed and its line under Theme changed (the longest).
      await screen('settings (theme picked)', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          await page.getByRole('button', { name: /profile menu/ }).click()
          await page.getByRole('menuitem', { name: 'Settings' }).click()
          await settle(page)
          const saffron = page.getByRole('radio', { name: /Saffron/ })
          await saffron.scrollIntoViewIfNeeded()
          await saffron.click({ force: true })
          await settle(page, 1400)
          return '[role=dialog]:not([aria-label="Channels and rooms"])'
        },
      })
      // A special day offers its theme: the day with the longest name.
      await screen('special day suggestion', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        init: () => localStorage.setItem('teamspoken.today', '2027-04-23'),
        setup: async (page) => {
          await page.getByRole('button', { name: 'Use theme' }).waitFor({ timeout: 8000 })
          await settle(page, 1200)
        },
      })
      await screen('device list with long names', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        init: windowsDevices,
        check: { hover: ['[role=option]'] },
        setup: async (page) => {
          await openSettings(page, phone)
          const picker = page.getByRole('combobox', { name: 'Microphone' })
          await picker.scrollIntoViewIfNeeded()
          await picker.click()
          await page.getByRole('option').first().waitFor({ timeout: 5000 })
          // The list's rows come in one after another.
          await settle(page, 1500)
          return '[role=listbox]'
        },
      })
      await screen('settings (changing email)', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        setup: async (page) => {
          if (phone) {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 400)
          }
          // Alex is a site admin: the portrait opens a menu with Settings in it.
          await page.getByRole('button', { name: /profile menu/ }).click()
          await page.getByRole('menuitem', { name: 'Settings' }).click()
          await settle(page)
          await page.getByRole('textbox', { name: 'Email' }).fill('alex@new.example')
          await page.getByPlaceholder('Current password').first().waitFor({ timeout: 5000 })
          await page.getByPlaceholder('Current password').first().fill('a strong password')
          await page.getByRole('button', { name: 'Show password' }).first().click()
          await settle(page, 300)
          return '[role=dialog]:not([aria-label="Channels and rooms"])'
        },
      })
      await screen('voice unavailable', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { headers },
        shot: phone ? undefined : '07-voice-unavailable.png',
        setup: async (page) => {
          await page.evaluate(() => localStorage.setItem('teamspoken.demo', 'down'))
          await page.getByRole('button', { name: /Join voice/ }).click()
          // The toast's title; the same words are also announced to screen readers.
          await page.getByText('Couldn’t join voice').first().waitFor({ timeout: 15000 })
          await settle(page, 900)
        },
      })
      // The call itself, played by the demo call: Maya speaking, Sam muted, then Leo's screen.
      const joinCall = async (page) => {
        await page.getByRole('button', { name: /Join voice/ }).click()
        await page.getByRole('button', { name: 'Leave call' }).waitFor({ timeout: 15000 })
        // The pointer is where Join voice was: off it, so the glass under it springs back to rest.
        await rest(page)
        await page.evaluate(() => window.demoCall.speak('Maya'))
        await settle(page, 1500)
      }
      // Joining: the droplet's ring copies the page into a picture while it turns, and shows it
      // until the call has joined. A portrait must look the same in that copy: its letter is a
      // picture (copied text loses its font or its glass) and its corners are in px (the copy
      // reads a % corner as px). The frame mid-turn is kept in the gallery.
      await screen('joining a call', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        setup: async (page) => {
          await page.getByRole('button', { name: /Join voice/ }).click()
          await sleep(160)
          if (galleryDir) {
            mkdirSync(galleryDir, { recursive: true })
            await page.screenshot({ path: join(galleryDir, `${viewport.name}-joining-a-call-mid-turn.png`) })
          }
          const wrong = await page.evaluate(() => {
            // People's portraits (channel tiles in the dock carry initials of their own).
            const tiles = [...document.querySelectorAll('.ts-tile[data-face]')]
            if (tiles.some((tile) => tile.querySelector('svg text'))) return 'a portrait letter is SVG text'
            // The letter is a picture (copied as it is); text only until that is drawn, in Geist. A
            // profile photo has no letter: it is a picture already.
            if (!tiles.length) return 'no portrait on the page'
            if (tiles.some((tile) => !tile.querySelector('.ts-letter-image, .ts-photo')))
              return 'a portrait letter is not a picture'
            const corner = getComputedStyle(tiles[0]).borderTopLeftRadius
            return corner.endsWith('px')
              ? null
              : `a portrait's corner is ${corner}, not px (the page copy reads px)`
          })
          if (wrong) throw new Error(wrong)
          await page.getByRole('button', { name: 'Leave call' }).waitFor({ timeout: 15000 })
          await rest(page)
          await settle(page, 1200)
        },
      })
      await screen('in a call', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { headers },
        shot: phone ? '14-phone-call.png' : '12-call.png',
        setup: joinCall,
      })
      // One person's volume, for me alone: their portrait (on a phone, their chip) opens it.
      await screen('person volume', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        setup: async (page) => {
          await joinCall(page)
          await page
            .getByRole('button', { name: /^Volume for / })
            .first()
            .click()
          await settle(page, 500)
          return '[role=dialog]'
        },
      })
      // The speaker in their volume, pressed: they are silent for me, and it says so.
      await screen('person volume, muted', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        setup: async (page) => {
          await joinCall(page)
          await page
            .getByRole('button', { name: /^Volume for / })
            .first()
            .click()
          await page.getByRole('button', { name: /^Mute / }).click()
          await page.getByRole('button', { name: /^Unmute / }).waitFor({ timeout: 5000 })
          await rest(page)
          await settle(page, 500)
          return '[role=dialog]'
        },
      })
      await screen('live screen in a call', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { headers },
        shot: phone ? '15-phone-live.png' : '13-live.png',
        setup: async (page) => {
          await joinCall(page)
          await page.evaluate(() => window.demoCall.share('Leo'))
          await page.locator('video').waitFor({ timeout: 10000 })
          await unswollen(page)
          // The stream's light crossfades in over 1.2 s after its first frame is read.
          await settle(page, 1500)
        },
      })
      // The sound of someone's shared screen, for me alone: the speaker beside the stream's title.
      // Its capsule goes when the mouse leaves it, so the pointer rests on it, on its number.
      await screen('stream volume', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        pointer: STREAM_VOLUME_NUMBER,
        shot: phone ? undefined : '18-stream-volume.png',
        setup: async (page) => {
          await joinCall(page)
          await page.evaluate(() => window.demoCall.share('Leo'))
          await page.locator('video').waitFor({ timeout: 10000 })
          await unswollen(page)
          await settle(page, 600)
          // Resting on the speaker opens its capsule; a click would mute.
          await page.getByRole('button', { name: /^Volume of Leo’s screen/ }).hover()
          await page.locator('[role=dialog]').waitFor({ timeout: 5000 })
          await settle(page, 500)
          return '[role=dialog]'
        },
      })
      // The speaker clicked: the stream is silent for me at once, its capsule open around it.
      await screen('stream volume, muted', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        pointer: STREAM_VOLUME_NUMBER,
        setup: async (page) => {
          await joinCall(page)
          await page.evaluate(() => window.demoCall.share('Leo'))
          await page.locator('video').waitFor({ timeout: 10000 })
          await unswollen(page)
          await settle(page, 600)
          await page.getByRole('button', { name: /^Volume of Leo’s screen/ }).click()
          await page.getByRole('button', { name: 'Unmute Leo’s screen' }).waitFor({ timeout: 5000 })
          await settle(page, 500)
          return '[role=dialog]'
        },
      })
      // Someone's screen popped out into its own window that stays on top: the stage keeps the
      // box and says where it went, and Pop out is pressed. The window is the browser's own.
      await screen('stream popped out', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { headers },
        shot: phone ? undefined : '23-popped-out.png',
        setup: async (page) => {
          await joinCall(page)
          await page.evaluate(() => window.demoCall.share('Leo'))
          await page.locator('video').waitFor({ timeout: 10000 })
          await unswollen(page)
          await settle(page, 600)
          await page.getByRole('button', { name: 'Pop out' }).click()
          await page.locator('[data-popped-out]').waitFor({ timeout: 5000 })
          await settle(page, 500)
        },
      })
      // A closer look at it (a phone has none): the button pressed, the picture larger than its box.
      if (!phone)
        await screen('zoomed in on a live screen', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          check: { headers, hover: ['[aria-label="Show the whole screen"]'] },
          shot: '24-zoomed-in.png',
          setup: async (page) => {
            await joinCall(page)
            await page.evaluate(() => window.demoCall.share('Leo'))
            await page.locator('video').waitFor({ timeout: 10000 })
            await unswollen(page)
            await settle(page, 600)
            await page.getByRole('button', { name: 'Zoom in' }).click()
            await page.locator('[data-zoom=in]').waitFor({ timeout: 5000 })
            await settle(page, 500)
          },
        })
      // My pen for the screen on the stage (a phone has none): pressed, with someone else's line
      // on the picture and their name by it.
      if (!phone)
        await screen('drawing on a live screen', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          check: { headers, hover: ['[aria-label="Stop drawing"]'] },
          shot: '22-drawing.png',
          setup: async (page) => {
            await joinCall(page)
            await page.evaluate(() => window.demoCall.share('Leo'))
            await page.locator('video').waitFor({ timeout: 10000 })
            await unswollen(page)
            await settle(page, 600)
            await page.getByRole('button', { name: 'Draw on the screen' }).click()
            await page.getByRole('button', { name: 'Stop drawing' }).waitFor({ timeout: 5000 })
            await page.evaluate(() => window.demoCall.draw('Maya', 'ring', [0.9, 0.39], 400))
            await settle(page, 200)
          },
        })
      // Full screen is the stream's box alone, the picture on black, with the stream's bar over it
      // while the pointer moves: in by the button, out and in again by double-click, as in any player.
      await screen('stream in full screen', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        setup: async (page) => {
          const inFullScreen = (yes) =>
            page.waitForFunction(
              (want) => (document.fullscreenElement?.querySelector('video') != null) === want,
              yes,
              { timeout: 5000 },
            )
          await joinCall(page)
          await page.evaluate(() => window.demoCall.share('Leo'))
          await page.locator('video').waitFor({ timeout: 10000 })
          await unswollen(page)
          await settle(page, 600)
          await page.getByRole('button', { name: 'Full screen' }).click()
          await inFullScreen(true)
          await page.locator('video').dblclick()
          await inFullScreen(false)
          await page.locator('video').dblclick()
          await inFullScreen(true)
          await settle(page, 500)
        },
      })
      // The stream's tools are in that bar, and what they open shows in full screen too.
      await screen('stream volume in full screen', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        pointer: STREAM_VOLUME_NUMBER,
        setup: async (page) => {
          await joinCall(page)
          await page.evaluate(() => window.demoCall.share('Leo'))
          await page.locator('video').waitFor({ timeout: 10000 })
          await unswollen(page)
          await settle(page, 600)
          await page.getByRole('button', { name: 'Full screen' }).click()
          const full = page.locator(':fullscreen')
          await full.locator('video').waitFor({ timeout: 5000 })
          await full.getByRole('button', { name: /^Volume of Leo’s screen/ }).hover()
          await full.locator('[role=dialog]').waitFor({ timeout: 5000 })
          await settle(page, 500)
        },
      })
      // In full screen my mic and deafen come along in the bar: both pressed (deafen crosses the
      // mic too). Full screen is entered with its key, F, and the stream's sound muted with M.
      await screen('full screen, muted and deafened', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        pointer: ':fullscreen [data-stream-bar] header',
        setup: async (page) => {
          await joinCall(page)
          await page.evaluate(() => window.demoCall.share('Leo'))
          await page.locator('video').waitFor({ timeout: 10000 })
          await unswollen(page)
          await settle(page, 600)
          await rest(page)
          await page.keyboard.press('KeyF')
          const full = page.locator(':fullscreen')
          await full.locator('video').waitFor({ timeout: 5000 })
          await page.keyboard.press('KeyM')
          await full.getByRole('button', { name: /^Volume of Leo’s screen, 0%/ }).waitFor({ timeout: 5000 })
          await full.getByRole('button', { name: 'Mute', exact: true }).click()
          await full.getByRole('button', { name: 'Unmute', exact: true }).waitFor({ timeout: 5000 })
          await full.getByRole('button', { name: 'Deafen', exact: true }).click()
          await full.getByRole('button', { name: 'Undeafen', exact: true }).waitFor({ timeout: 5000 })
          await settle(page, 500)
        },
      })
      // Photos in the chat of a call: each in its box (at most 240 × 180 on a phone), inside the
      // chat's card.
      await screen('photos in a call', viewport, {
        who: alex,
        path: roomPath(friday, rooms.study),
        check: { headers },
        setup: async (page) => {
          await page.getByRole('button', { name: /Join voice/ }).click()
          await page.getByRole('button', { name: 'Leave call' }).waitFor({ timeout: 15000 })
          await rest(page)
          await page.locator('[data-attachment=image] img').last().waitFor({ timeout: 5000 })
          await settle(page, 1500)
          const out = await page.evaluate(() => {
            const card = document.querySelector('[role=log]')?.getBoundingClientRect()
            return [...document.querySelectorAll('[data-attachment=image]')]
              .map((photo) => photo.getBoundingClientRect())
              .filter((box) => card && (box.right > card.right + 0.5 || box.left < card.left - 0.5))
              .map((box) => `${Math.round(box.left)}..${Math.round(box.right)}`)
          })
          if (out.length) throw new Error(`a photo runs out of the chat: ${out.join(', ')}`)
        },
      })
      // A phone's keyboard, up while I type in a call: the app keeps to what is visible above it
      // and the chat takes the room's place; with the keyboard gone, the room and its controls
      // are back. (A browser here has no keyboard: a stand-in visual viewport plays it, 336 px.)
      const keyboard = () => {
        const real = window.visualViewport
        const fake = new EventTarget()
        let up = false
        for (const key of ['width', 'offsetLeft', 'pageLeft', 'pageTop', 'scale'])
          Object.defineProperty(fake, key, { get: () => real[key] })
        Object.defineProperty(fake, 'offsetTop', { get: () => 0 })
        Object.defineProperty(fake, 'height', { get: () => (up ? window.innerHeight - 336 : real.height) })
        Object.defineProperty(window, 'visualViewport', { get: () => fake })
        window.__keyboard = (on) => {
          up = on
          fake.dispatchEvent(new Event('resize'))
        }
      }
      const typeInCall = async (page) => {
        await joinCall(page)
        await page.getByRole('combobox', { name: /^Message / }).focus()
        await page.evaluate(() => window.__keyboard(true))
        await page.locator('.ts[data-keyboard]').waitFor({ timeout: 5000 })
        await settle(page, 300)
      }
      if (phone)
        await screen('typing in a call', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          init: keyboard,
          check: { focus: false },
          setup: async (page) => {
            await typeInCall(page)
            const wrong = await page.evaluate(() => {
              const app = document.querySelector('.ts').getBoundingClientRect()
              const field = document.querySelector('textarea').getBoundingClientRect()
              if (Math.round(app.height) !== window.innerHeight - 336)
                return `the app is ${app.height} px tall`
              if (field.bottom > app.bottom) return 'the message field is under the keyboard'
              if (document.querySelector('[aria-label="Leave call"]')?.getClientRects().length)
                return 'the call controls are still shown'
              return null
            })
            if (wrong) throw new Error(wrong)
          },
        })
      if (phone)
        await screen('in a call after typing', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          init: keyboard,
          check: { headers },
          setup: async (page) => {
            await typeInCall(page)
            await page.evaluate(() => {
              document.activeElement.blur()
              window.__keyboard(false)
            })
            await page.locator('.ts[data-keyboard]').waitFor({ state: 'detached', timeout: 5000 })
            await page.getByRole('button', { name: 'Leave call' }).waitFor({ timeout: 5000 })
            await settle(page, 400)
            const app = await page.evaluate(
              () => document.querySelector('.ts').getBoundingClientRect().height,
            )
            if (Math.round(app) !== 844) throw new Error(`the app is ${app} px tall after the keyboard`)
          },
        })
      await screen('alone in a call', viewport, {
        who: alex,
        path: roomPath(friday, rooms.movies),
        check: { headers },
        setup: joinCall,
      })
      // Each control pressed and pressed back: a label that has changed is laid out by the kit's
      // swap, not by the first render, and must come out the same.
      await screen('call controls after use', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { headers },
        setup: async (page) => {
          await joinCall(page)
          for (const [press, back] of [
            ['Mute', 'Unmute'],
            ['Deafen', 'Undeafen'],
            ['Noise suppression', 'Noise suppression'],
          ]) {
            await page.getByRole('button', { name: press, exact: true }).click()
            await settle(page, 400)
            await page.getByRole('button', { name: back, exact: true }).click()
            await settle(page, 400)
          }
          await rest(page)
          await settle(page, 600)
        },
      })
      // And left pressed, the states a first press leaves behind: muted with noise suppression
      // off, then deafened (which crosses the mic as well, and my own portrait's badge).
      await screen('call controls pressed once', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { headers },
        setup: async (page) => {
          await joinCall(page)
          await page.getByRole('button', { name: 'Mute', exact: true }).click()
          await settle(page, 400)
          await page.getByRole('button', { name: 'Noise suppression', exact: true }).click()
          await rest(page)
          await settle(page, 800)
        },
      })
      await screen('deafened in a call', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { headers },
        setup: async (page) => {
          await joinCall(page)
          await page.getByRole('button', { name: 'Deafen', exact: true }).click()
          await page.getByRole('button', { name: 'Unmute', exact: true }).waitFor({ timeout: 5000 })
          await page.getByRole('img', { name: 'Deafened' }).first().waitFor({ timeout: 5000 })
          await rest(page)
          await settle(page, 800)
        },
      })
      // What a device too slow for the noise filter is told, once, when the browser's own
      // suppression takes over.
      await screen('noise filter gives way', viewport, {
        who: alex,
        path: roomPath(friday, rooms.gameNight),
        check: { headers },
        setup: async (page) => {
          await joinCall(page)
          await page.evaluate(() => window.demoCall.slowDevice())
          await page.getByText('Noise filter switched off').first().waitFor({ timeout: 5000 })
          await settle(page, 900)
        },
      })
      if (!phone) {
        // Someone else's screen: the header carries how much of it I take (the phone's has no
        // room for the word), and the label says what arrives.
        const watchLeo = async (page) => {
          await joinCall(page)
          await page.evaluate(() => window.demoCall.share('Leo'))
          await page.locator('video').waitFor({ timeout: 10000 })
          await page.getByRole('button', { name: 'Stream quality: Full' }).waitFor({ timeout: 10000 })
          await unswollen(page)
          await settle(page, 600)
        }
        await screen('stream quality menu', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          check: { hover: ['[role=menuitemradio]'] },
          shot: '19-stream-quality.png',
          setup: async (page) => {
            await watchLeo(page)
            await page.getByRole('button', { name: 'Stream quality: Full' }).click()
            await settle(page, 400)
            return '[role=menu]'
          },
        })
        // The lighter picture, chosen while watching: the trigger and the label follow.
        await screen('watching a stream in Light', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          check: { headers },
          setup: async (page) => {
            await watchLeo(page)
            await page.getByRole('button', { name: 'Stream quality: Full' }).click()
            await page.getByRole('menuitemradio', { name: /Light/ }).click()
            await page.getByRole('button', { name: 'Stream quality: Light' }).waitFor({ timeout: 10000 })
            await page.getByText(/^720p\d*$/).waitFor({ timeout: 10000 })
            await rest(page)
            await settle(page, 600)
          },
        })
        // My own screen (a phone has nothing to share): the header carries the mode, and the
        // label says what is sent, not what is captured.
        const shareMine = async (page) => {
          await joinCall(page)
          await page.getByRole('button', { name: 'Share screen' }).click()
          await page.locator('video').waitFor({ timeout: 10000 })
          await page.getByRole('button', { name: 'Stream mode: Auto' }).waitFor({ timeout: 10000 })
          await page.getByText('1080p60', { exact: true }).waitFor({ timeout: 10000 })
          await rest(page)
          await unswollen(page)
          await settle(page, 600)
        }
        await screen('sharing my screen', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          check: { headers },
          shot: '16-sharing.png',
          setup: shareMine,
        })
        await screen('stream mode menu', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          check: { hover: ['[role=menuitemradio]'] },
          shot: '17-stream-mode.png',
          setup: async (page) => {
            await shareMine(page)
            await page.getByRole('button', { name: 'Stream mode: Auto' }).click()
            await settle(page, 400)
            return '[role=menu]'
          },
        })
        // The other mode, chosen while sharing: the trigger and the label follow.
        await screen('sharing my screen in Crisp', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          check: { headers },
          setup: async (page) => {
            await shareMine(page)
            await page.getByRole('button', { name: 'Stream mode: Auto' }).click()
            await page.getByRole('menuitemradio', { name: /Crisp/ }).click()
            await page.getByRole('button', { name: 'Stream mode: Crisp' }).waitFor({ timeout: 10000 })
            await page.getByText('1440p15', { exact: true }).waitFor({ timeout: 10000 })
            await rest(page)
            await settle(page, 600)
          },
        })
      }
      if (phone) {
        await screen('phone navigation sheet', viewport, {
          who: alex,
          path: roomPath(friday, rooms.gameNight),
          check: { headers: 'sheet', hover: ['[aria-label="Channels and rooms"] [data-row]'] },
          shot: '09-phone-navigation.png',
          setup: async (page) => {
            await page.getByRole('button', { name: /Channels and rooms/ }).click()
            await settle(page, 500)
          },
        })
      }
      await screen('not in a channel (removed)', viewport, {
        who: jo,
        path: `/c/${friday}`,
        shot: phone ? undefined : '10-kicked.png',
        setup: async (page) => {
          await page.getByRole('log').waitFor({ timeout: 10000 })
          await alex.del(`/channels/${friday}/members/${jo.user.id}`)
          await page.getByText('You’re not in a channel').waitFor({ timeout: 10000 })
          await settle(page, 900)
        },
      })
      // Jo comes back for the next size.
      await jo.post(`/invites/${data.fridayCode}/accept`)
    }

    await browser.close()
  } finally {
    cleanup()
  }

  const outFile = join(import.meta.dirname, '..', 'node_modules', '.layout-audit.json')
  writeFileSync(outFile, JSON.stringify(failures, null, 2))
  console.log(
    `\n${checked} screen checks, ${failures.length} problems${failures.length ? ` (also in ${outFile})` : ''}.`,
  )
  if (verbose) console.log(JSON.stringify(failures, null, 2))
  process.exit(failures.length ? 1 : 0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
