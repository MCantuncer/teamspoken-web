# Speik web

The browser app for Speik (this repository keeps its first name, `teamspoken-web`): a place for small groups of friends.
You join channels (one per group, listed in the dock on the left); a channel holds rooms, and
every room is always on, with its own chat history and its own voice call (LiveKit).
API contract: `teamspoken-api/docs/ARCHITECTURE.md`.

## Quick start

Needs Node 22.18 or newer (the same as `teamspoken-api`) and pnpm. On an older Node,
`pnpm install` stops and says so.

```bash
pnpm install
# In ../teamspoken-api: cp .env.example .env && pnpm install && pnpm dev
# Optional, for voice: docker compose -f docker-compose.dev.yml up (LiveKit on :7880)
pnpm dev          # http://localhost:5173, proxies /api (and the WebSocket) to :3000
```

Open the owner invite link the API prints on its first start. Routes: `/invite/:code`,
`/c/:channelId/r/:roomId` (`/` and `/c/:channelId` redirect to the last room you had open). Set `TEAMSPOKEN_API`
to proxy to another API origin.

Accounts have no password. If your session is gone (cleared cookies, a new device, a press of
Sign out), run `pnpm sign-in-link <nickname>` in teamspoken-api and open the link it prints:
`/sign-in/:token` signs that account back in, once.

## Demo call

`pnpm dev:demo` runs the app with a stand-in for the media server (`src/dev/demoCall.ts`), so the
whole call can be seen and clicked through with only the API running. Join voice works as usual;
the people the API lists in the room take turns speaking, one is muted, and a few seconds in the
first one shares a screen (a drawn scene, played as a real 1080p60 track). No microphone or screen
is asked for: your own share is the same scene behind a pretend sender, so Smooth and Crisp can be
switched and read off the label.

In the browser console, `demoCall.share('Leo')`, `demoCall.stopShare()`, `demoCall.speak('Maya')`
and `demoCall.speak(null)` drive it by hand, `demoCall.draw('Maya', 'ring', [0.8, 0.4])` has
someone draw on the live screen (a ring, an underline or a tick at a point of the picture), and
`demoCall.slowDevice()` plays a device too slow for the noise filter.
`localStorage['teamspoken.demo']` changes the script: `'talk'` (no one shares on their own) or
`'down'` (the voice server cannot be reached).

It exists only in `vite --mode demo`. A normal build drops the branch and the file.

## Screen share

A shared screen is sent in one of two modes. Auto, the default, picks between them, and both can
be chosen by hand above your own stream while sharing (`src/features/voice/screenShare.ts` has
the numbers, `session.ts` applies them):

| Mode   | For             | Sends                   | When the line or the machine cannot keep up |
| ------ | --------------- | ----------------------- | ------------------------------------------- |
| Smooth | games and video | up to 1080p60, 8 Mbit/s | the picture gets smaller, never choppy      |
| Crisp  | text and code   | up to 1440p15, 5 Mbit/s | frames are dropped, never sharpness         |

Auto looks at a 64x27 copy of the shared picture once a second. Nearly nothing changed four times
in a row: it is text, a desktop or a slide, and goes out in Crisp. A good part changed twice in a
row: it is a game or a video, and goes out in Smooth. It starts in Smooth.

A size such as 1080p is a frame the picture fits inside, whichever way up: a 21:9 monitor
(3440x1440) goes out as 1920x804 in Smooth and 1280x536 in its 720p layer. In Crisp it goes out
pixel for pixel, up to 3840 wide, because its text is small to begin with. Each side of
a layer is even, trimmed by a pixel or two where needed. Hardware H.264 encoders take only even
sizes and many stop at 1920 wide; outside that the browser encodes in software without saying
so, which on a real call held a 21:9 game at 18 frames a second.

The capture follows the mode (2560x1440 at 60 frames a second in Smooth, 3840x1440 at 30 in
Crisp), on the same live track: changing mode needs no new pick of the screen and nobody watching
sees a break. A 720p layer goes out as well while someone
needs it (a phone, a viewer on Light). A computer on Full is sent the top layer whatever size its
window is: the 720p layer is not the same picture made smaller (in Smooth it has half the frames
and a fifth of the bits), and a game watched in a window was choppy on it. A phone or tablet is
sent the layer that covers the real pixels of the stream on its screen. The codec is H.264 where
the device encodes it in hardware, otherwise VP8. Tab or system audio comes along in stereo where
the browser offers it (Chrome and Edge). The label above your own stream is what is being sent,
read from the sender, not what is captured. It names the standard size nearest to the picture's
pixels, so a 1920x804 picture reads 1080p and the same picture a step smaller, 1440x603, reads
720p; the exact size is the label's tooltip.

Watching, the stream's tools sit beside its title (`src/features/stage/StreamTools.tsx`). The
word before them is how much of the stream you take (`WatchQualityMenu.tsx`): Full, the top layer
at any size, or Light, the 720p layer alone, for a slow line or mobile data (in Smooth that is
1.5 Mbit/s where Full is 8). It is yours alone, it holds for every screen you watch and it is
remembered on the device; the label after the tools shows what arrives. A phone has no room for
the word, and held upright it is sent the 720p layer anyway. The
speaker sets how loud that stream's sound is for you alone, apart from its owner's voice, and is
remembered on the device; it shows only when the stream has sound. Full screen shows the picture
on black: the button or a double-click goes in, Escape or a double-click comes out. The stream's
title and tools are a bar over the picture there (`StreamBar`), up while the pointer moves and
gone after 2.5 s of stillness, so the sound can be turned down and the stream changed without
leaving. Full screen is left out where the browser has no element full screen (an iPhone).

A wide monitor is only readable a part at a time on a smaller screen, so someone else's screen can
be looked at up close (`ZoomView.tsx`, `zoom.ts`): the magnifier shows it at its own size and goes
back, a trackpad pinch or Ctrl (Command) and the wheel zoom at the pointer, and zoomed in a drag
or a scroll moves the picture. It is yours alone, and each screen starts whole. A phone has no
zoom yet.

The pen beside the tools draws on the screen for everyone in the call (`InkLayer.tsx`, and
`src/features/voice/ink.ts` for how a line travels): press it and the pointer over the picture is
your pen, a dot of your own colour; press it again, or Escape, to put it down. Each person draws
in their colour, with their name by the end of their line while they draw. A press without a move
is a dot with a ring opening from it. Nothing is kept: what someone draws stays whole while they
draw (an arrow, a word) and fades a few seconds after their pen last lifted, so there is nothing
to clear. Lines live in the picture's own space, so they sit on the same things for everyone, at
any size and in full screen. They travel as LiveKit data packets, unchecked while the pen moves
(each repeats the points before it, so a lost one leaves no gap) and reliably at the end. A phone
shows the lines and has no pen. "Drawings on shared screens" in Settings turns the lines and the
pen off for that device. The person sharing sees the lines in Speik, on their own stream; a web
page cannot draw over the window or game they share.

On a real call, two commands in the browser console say where a choppy stream loses its frames
(`src/features/voice/streamNumbers.ts`). Each reads the browser's counters twice, a second apart,
so it takes a second and every rate is measured.

- `teamspoken.screenStats()`, where the screen is shared: whether this device offers H.264 in
  hardware (`h264OnThisDevice`), the frames a second the browser
  captures, what the line can carry up, and a row per layer with its size, frames and kbit/s
  sent, the encoder, whether it is hardware, the milliseconds it spends on a frame, and what
  limits it (`cpu`, `bandwidth` or `none`).
- `teamspoken.watchStats()`, where it is watched: a row per stream with the size, frames and
  kbit/s that arrive, the decoder, frames thrown away on this device, packets lost on the way,
  and freezes.

Both end with a `reading`, a sentence naming the most likely cause: the capture falls short (a
game that uses the whole graphics card), the encoder is too busy, the upload or the layer's own
bitrate is too small, nobody takes the top layer, packets are lost, or the viewer's device does
not keep up.

## Noise suppression

With noise suppression on, your mic goes through a speech model on your own device before it is
sent: DeepFilterNet3, running as WebAssembly in an audio worklet
(`src/features/voice/noiseFilter.ts`, through `@workadventure/noise-suppression`). Nothing is
uploaded for it. It removes what the browser's own suppression lets through: a keyboard, a tap on
the desk, a fan, a street.

- **Route.** The mic opens on the browser's own suppression, which covers the wait for the
  model. Once the model runs, the mic is reopened without it, so one denoiser works on the voice,
  not two. Echo cancellation and gain control stay the browser's. Off means neither.
- **Start.** The model starts four seconds after a call connects, not with it: loading it while
  Join voice turns the page made the ring stutter. Switching noise suppression by hand applies
  at once.
- **Download.** About 12 MB on the first join with noise suppression on (the model 8 MB, its
  engine under 4 MB compressed), from this app's own files, then cached for good.
- **Delay.** 71 ms on your voice's way out.
- **When it cannot run.** A device that cannot keep up in real time, or a load that fails, gets
  the browser's own suppression instead and a notice saying so. Too slow lasts until the page is
  loaded again; a failed load is tried again on the next call.
- **Serving it.** The page's Content-Security-Policy needs `'wasm-unsafe-eval'` in `script-src`
  to compile the engine; the `Caddyfile` has it, and serves the engine precompressed (2.8 MB).

On a real call, `teamspoken.noiseStats()` in the browser console prints what is cleaning
your mic (`model`, `browser` or `off`), the delay it adds, and what the model costs on your
device as a share of real time.

## Which way a call travels

Browsers reach the voice server, best first: straight over UDP, over TCP 7881, then through the
server's TURN relay on port 443 (over UDP, then over TLS). They choose on their own. Two console
helpers check it on a real call:

- `teamspoken.connection()` says which path this call uses (`direct, UDP`, `relay, TLS on 443`
  and so on) and the round trip to the server.
- `teamspoken.relayOnly(true)` makes every join from this browser use the relay alone, to prove
  it works from a network that would never need it. Leave and join voice again for it to apply;
  `teamspoken.relayOnly(false)` turns it off.

These console helpers work in production builds too: they only read this tab's own call.

## Scripts

| Script                      | What it does                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------- |
| `pnpm dev`                  | Vite dev server                                                                       |
| `pnpm dev:demo`             | the same, with the demo call in place of a media server                               |
| `pnpm build`                | type check, production build, pre-rendered landing page, precompress, first-load size |
| `pnpm typecheck`            | type check only                                                                       |
| `pnpm test`                 | unit tests (`node --test`, the screen share arithmetic)                               |
| `pnpm lint` / `pnpm format` | Biome check / fix and format                                                          |
| `pnpm preview`              | serve the build                                                                       |
| `pnpm audit:layout`         | layout audit of every screen and state (see below)                                    |

## Layout audit

`pnpm audit:layout` (`scripts/layout-audit.mjs`) builds the app in demo mode (the one difference
from what ships: the demo call plays the call), starts a throwaway API from `../teamspoken-api`
(or `TEAMSPOKEN_API_DIR`) on a fresh SQLite file, seeds the brief's scenario plus edge cases
through the API (people in calls via signed LiveKit webhooks), and opens every screen and state
at 1440×900, 1280×720, 1920×1080 and 390×844: invites, signed out, the sign-in link, rooms, long
names and history, locked
chat, the chat moved to its own window and that window, menus, dialogs, toasts, voice
unavailable, in a call, a live screen, alone in a call, the
call controls after each has been pressed and while left pressed (muted, deafened), the noise
filter giving way, drawing on a live screen, sharing your own screen in each mode and its mode
menu, a person's volume and a stream's (each also muted), the stream's quality menu, watching it
in Light and in full screen, no rooms, no channel, the phone sheet, the microphone and speaker
pickers with a system's long device names.
It fails on any of these:

- **inset**: text closer than 8 px to the edge of the box that paints around it (a highlighted
  row, a field, a button), at rest and while hovered; a placeholder wider than its field.
- **gaps**: siblings in a flow (flex, grid or block) whose distance is off the spacing scale
  (0, 4, 8, 12, 16, 24, 32, 48).
- **overflow**: a page that scrolls sideways, an element past the viewport, content cut without
  an ellipsis, a scroller that scrolls sideways.
- **targets**: a control under 32 × 32 px (its label counts when it wraps it).
- **icons**: an icon whose centre is more than 1 px off the centre of the text beside it.
- **rows**: a `data-row` that is not 40 px tall, or whose highlight is cut by its scroller or not
  symmetric in its panel or menu.
- **touching**: two pieces of a control's label (an icon, a word, a value) less than 4 px apart.
- **wrap**: a label that wraps onto a second line inside a one-line control (a button, a picker,
  an option, a menu item). A long name ends in an ellipsis instead.
- **align**: the rooms and chat titles and the first channel mark off one line; the composer, the
  call controls and the profile button off one line; panel tops and bottoms uneven.
- **focus**: a focus ring cut by a scrolling or clipping ancestor (every control is focused from
  the keyboard).

`--shots <dir>` also writes the app screenshots (`01`–`22`, @2x), `--gallery <dir>` every screen
for review, `--only <name>` and `--viewport 1440x900,390x844` narrow the run. Playwright is
resolved from this project, `NODE_PATH` or `/opt/node-tools/node_modules`.

## Container image

`Dockerfile` builds the app and serves it with Caddy on port 8080 (plain HTTP),
as the unprivileged `nobody` user. `Caddyfile` holds the serving rules: built
files under `/assets/` are cached for a year, the app shell is revalidated on
every load so a release reaches people on their next visit, every app route
gets the shell (an unknown address gets it with a 404), `/` with no session
cookie gets the pre-rendered landing page, and the security headers (a Content-Security-Policy that only
allows the app's own files plus the LiveKit host in `RTC_DOMAIN`) are set here.

`pnpm build` ends with `scripts/precompress.mjs`: it writes Brotli, zstd and
gzip copies of every built file that compresses, which Caddy serves as they are
(no compression work per request, and 15 to 20 percent smaller than on the
fly), then prints what a first visit downloads against a 360 KB budget. Over
budget is a warning, so a release is never blocked by it.

Before that, `scripts/prerender.mjs` renders the landing page to plain HTML
(`dist/landing.html`, with its own title, description, canonical address and
schema.org data). Search engines and AI assistants that do not run JavaScript
read it, and visitors see the page before the code arrives. The app shell
(`index.html`) carries `noindex`, so only the landing page is in search.
`public/robots.txt` and `public/sitemap.xml` are Caddy templates for the
site's own address; add new public pages to the sitemap.

TLS and the `/api` proxy belong to the reverse proxy in front of it. The whole
setup for one server is in `teamspoken-api`: `docs/DEPLOYMENT.md`.

## Stack and layout

Vite 8, React 19, TypeScript 7, Tailwind CSS 4, TanStack Query, React Router,
livekit-client 2 (loaded on the first join), Hugeicons, Biome 2.

```
src/api/              typed client, endpoints, query hooks and cache helpers
src/realtime/         the one WebSocket (backoff + reconnect) feeding the cache; unread rooms
src/features/dock/    channel dock: order (drag or Alt+Arrow), unread, in-call badge, add channel
src/features/channel/ rooms sidebar, people in voice, channel menu, members and roles, invites
src/features/room/    routes and redirects, the room screen (desktop and phone)
src/features/stage/   the room's people, live screen share, its tools and pen, volume, call controls
src/features/chat/    history with paging, composer, chat lock, room menu, the chat's own window
src/features/voice/   the LiveKit session, push-to-talk, the noise filter, lines drawn on a screen
src/components/       Face (portraits), dialogs, menu, icons; liquid-glass/ (vendored)
src/lib/              portraits (Aurora tiles, drawn locally), the canvas's light, formatting
src/dev/              the demo call (only in `--mode demo`)
```

Design: Direction A, "Quiet sidebar" (round 5). One accent (`#4FE3C1`) for the speaking ring,
live dot, the action button, focus and unread; Geist at 13 / 15 / 20 px.

The centre column is the room. With no screen live it is the room's people: large portraits on
the open canvas with no box around them, the speaking ring breathing with each voice, and Join
voice right under them before the call. A room is lit by who is in it: the canvas takes two soft
lights from the hues of the first two people (12%, kept to the tones that stay clean on a dark
canvas: emerald through blue and violet to rose), and an empty room is dark. A live stream takes
the stage and lights the canvas instead (two colours sampled from the video once a second, 18% at
most), with the people in a strip under it. All motion stops under `prefers-reduced-motion`.

A room's chat can move into a window of its own (the control beside the members, in the chat's
header), for whoever is sharing a screen or working in another app. With Document
Picture-in-Picture (Chrome, Edge, Opera, Firefox) the window stays above every other window;
elsewhere (Safari) it is a plain small window; a phone has no such control. The window is an empty
page that the app draws into (`src/features/chat/chatWindow.ts`, `ChatWindowHost.tsx`), so it has
no session or connection of its own: it shares the app's, keeps its room while the app moves to
another, counts that room as read, and closes with the app. The app shows one line in the chat's
place until the window is closed. Code that runs in the window takes its `window` from the element
it works on (`ownerDocument.defaultView`), not from the global one.

## Design rules

UI is built with [Liquid Glass UI](https://liquidglass.onemorethink.dev) and follows its
[layout rules](https://liquidglass.onemorethink.dev/docs/layout.md): glass on controls,
plain panels; one control height per row (40 or 48 px); 8 px or more between glass buttons;
icons with `aria-label`s; panels fill the viewport and scroll inside. Respect
`prefers-reduced-motion`.

Spacing is on the scale 4, 8, 12, 16, 24, 32, 48. Panels have 16 px of padding. A highlighted
row (a room, Add room, a menu item) is 40 px with 12 px of padding inside its highlight; in a
panel its scroller reaches 12 px into the gutter (`rowList` / `rowClass` in
`src/components/Panel.tsx`), so the text stays on the panel's content line and the highlight
sits 4 px inside the panel, as items sit 4 px inside a menu. Focus rings on rows are drawn
inside, so no scroller cuts them. Dialogs keep their content 24 px in and their answers 16 px
from the edge. The `--ts-*` tokens live on `:root`, because dialogs, menus and toasts render
outside the app's root.

`src/components/liquid-glass/` is installed with
`npx shadcn@4.24.1 add https://liquidglass.onemorethink.dev/r/liquid-glass.json` and kept
verbatim (MIT, see its `LICENSE`). Customise it only through documented props and classes;
Biome skips that folder.

One-line fields are 40 px capsules, the shape of the pill buttons they always sit with; the
chat composer, which grows, keeps the panels' 8 px corners. Empty states (an empty room, no
rooms, no channel) are words on the open canvas with their one action 24 px under them, never
a box. Toasts come in at the top centre, over the stage, so they do not cover a panel's header.

The one key action on a screen is the accent action button, and it is what turns the page. Join
voice: the stage leans in towards the button while the call connects, then a ring in the accent
opens from it and the call is behind it (`src/features/stage/useTurn.ts` holds the stage as it
was until then). The first stream on the stage arrives the same way (`useArrival.ts`): your own
from Share screen, and someone else's from the same button, which takes their name, goes by
itself and is Share screen again once their picture is there. A second stream joins the first
with no turn. Where no ring can play (reduced motion, no WebGL2, no view transitions), the change
simply appears.
