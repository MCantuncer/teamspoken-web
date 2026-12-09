# TeamSpoken web

The browser app for TeamSpoken: a private, invite-only place for 2 to 10 friends.
Every room is always on, with a voice call (LiveKit) and a text chat.
API contract: `teamspoken-api/docs/ARCHITECTURE.md`.

## Quick start

```bash
pnpm install
# In ../teamspoken-api: cp .env.example .env && pnpm install && pnpm dev
# Optional, for voice: docker compose -f docker-compose.dev.yml up (LiveKit on :7880)
pnpm dev          # http://localhost:5173, proxies /api (and the WebSocket) to :3000
```

Open the owner invite link the API prints on its first start. Set `TEAMSPOKEN_API`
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
src/api/         typed client, endpoints, query hooks and cache helpers
src/realtime/    the one WebSocket (backoff + reconnect) feeding the query cache
src/features/    auth (invite), shell (sidebar), room, chat, voice, settings
src/components/  Avatar, and liquid-glass/ (vendored, see below)
```

## Design rules

UI is built with [Liquid Glass UI](https://liquidglass.onemorethink.dev) and follows its
[layout rules](https://liquidglass.onemorethink.dev/docs/layout.md): glass on controls,
plain panels; one control height per row (40 or 48 px); 8 px or more between glass buttons;
icons with `aria-label`s; panels fill the viewport and scroll inside. Respect
`prefers-reduced-motion`.

`src/components/liquid-glass/` is installed with
`npx shadcn@4.24.1 add https://liquidglass.onemorethink.dev/r/liquid-glass.json` and kept
verbatim (MIT, see its `LICENSE`). Customise it only through documented props and classes;
Biome skips that folder.
