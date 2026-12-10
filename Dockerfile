# syntax=docker/dockerfile:1

# Builds the app and serves it as static files with Caddy on port 8080 (plain
# HTTP). TLS and the /api proxy belong to the reverse proxy in front of it: see
# docs/DEPLOYMENT.md in teamspoken-api.

FROM node:24-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM caddy:2.11-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
# Caddy writes its autosaved config and state under these; the app itself is read-only.
RUN mkdir -p /config/caddy /data/caddy && chown -R 65534:65534 /config /data
USER 65534:65534
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD ["wget", "-q", "--spider", "http://127.0.0.1:8080/healthz"]
