FROM caddy:2.10.2-alpine@sha256:4c6e91c6ed0e2fa03efd5b44747b625fec79bc9cd06ac5235a779726618e530d AS certificates
FROM node:24-bookworm-slim@sha256:a5f4366e834695d5f363b920c104953a535d3a9864d1bdf74566a0ebe01daee5
ENV DEBIAN_FRONTEND=noninteractive DISPLAY=:99 CONNECTION_NODE_MODULES=/opt/runtime/node_modules
COPY --from=certificates /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
ARG DEBIAN_MIRROR=deb.debian.org
RUN sed -i "s|http://deb.debian.org|https://${DEBIAN_MIRROR}|g" /etc/apt/sources.list.d/debian.sources && apt-get update -o APT::Update::Error-Mode=any && apt-get install -y --no-install-recommends chromium xvfb x11vnc novnc websockify fonts-noto-cjk ca-certificates tini && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/runtime
RUN npm install --ignore-scripts --no-audit --no-fund playwright@1.62.1
WORKDIR /app
COPY --chown=node:node . /app/
USER node
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "cloud/run.mjs"]
