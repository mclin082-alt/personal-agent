# One image serves both api and worker (different start commands), plus the built web static files.
FROM node:22-bookworm-slim AS deps
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc tsconfig.base.json ./
COPY app/server/package.json app/server/
COPY app/web/package.json app/web/
COPY packages/domain/package.json packages/domain/
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY app/server app/server
COPY app/web app/web
COPY packages/domain packages/domain
RUN pnpm --filter @pa/web build

FROM build AS runtime
ENV NODE_ENV=production
WORKDIR /repo/app/server
USER node

# Web front: Caddy serves the built static files and proxies /api to the api service (HTTPS via Let's Encrypt).
FROM caddy:2-alpine AS web
COPY --from=build /repo/app/web/dist /srv
COPY deploy/Caddyfile /etc/caddy/Caddyfile
