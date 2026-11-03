# 一个镜像同时承载 api 与 worker（不同启动命令），以及构建好的 web 静态文件。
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
