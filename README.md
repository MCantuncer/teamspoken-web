# TeamSpoken web

The browser app for TeamSpoken: a private, invite-only place for small groups of friends.
You join channels (one per group, listed in the dock on the left); a channel holds rooms, and
every room is always on, with its own chat history and its own voice call (LiveKit).
API contract: `teamspoken-api/docs/ARCHITECTURE.md`.

## Quick start

```bash
pnpm install
# In ../teamspoken-api: cp .env.example .env && pnpm install && pnpm dev
# Optional, for voice: docker compose -f docker-compose.dev.yml up (LiveKit on :7880)
pnpm dev          # http://localhost:5173, proxies /api (and the WebSocket) to :3000
```

Open the owner invite link the API prints on its first start. Routes: `/invite/:code`,
`/c/:channelId/r/:roomId` (`/` and `/c/:channelId` redirect to the last room you had open). Set `TEAMSPOKEN_API`
to proxy to another API origin.

## Scripts

| Script                      | What it does                                                   |
| --------------------------- | -------------------------------------------------------------- |
| `pnpm dev`                  | Vite dev server                                                |
| `pnpm build`                | type check (`tsc --noEmit`, TypeScript 7) and production build |
| `pnpm typecheck`            | type check only                                                |
| `pnpm lint` / `pnpm format` | Biome check / fix and format                                   |
| `pnpm preview`              | serve the build                                                |

## Stack and layout

Vite 8, React 19, TypeScript 7, Tailwind CSS 4, TanStack Query, React Router,
livekit-client 2 (loaded on the first join), Hugeicons, Biome 2.

```
src/api/              typed client, endpoints, query hooks and cache helpers
src/realtime/         the one WebSocket (backoff + reconnect) feeding the cache; unread rooms
src/features/dock/    channel dock: order (drag or Alt+Arrow), unread, in-call badge, add channel
src/features/channel/ rooms sidebar, people in voice, channel menu, members and roles, invites
src/features/room/    routes and redirects, the room screen (desktop and phone)
src/features/stage/   live screen share, quality label, people strip, volume, call controls
src/features/chat/    history with paging, composer, chat lock, room menu
src/features/voice/   the LiveKit session, push-to-talk
src/components/       Face (portraits), dialogs, menu, icons; liquid-glass/ (vendored)
src/lib/              portraits (DiceBear Lorelei, CC0), stream wash, formatting
```

Design: Direction A, "Quiet sidebar" (round 5). One accent (`#4FE3C1`) for the speaking ring,
live dot, the action button, focus and unread; Geist at 13 / 15 / 20 px. A live stream lights
the canvas (two colours sampled from the video once a second, 18% at most). All motion stops
under `prefers-reduced-motion`.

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
