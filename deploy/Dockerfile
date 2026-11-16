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
# The version stamped into the web app (app/web/vite.config.ts); git archive fills it in.
COPY deploy/VERSION deploy/VERSION
COPY app/server app/server
COPY app/web app/web
COPY packages/domain packages/domain
RUN pnpm --filter @pa/web build

FROM build AS runtime
# A CJK font for PDF downloads of Libraries documents (docs/design/features/libraries.md).
RUN apt-get update && apt-get install -y --no-install-recommends fonts-wqy-zenhei && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /repo/app/server
USER node
