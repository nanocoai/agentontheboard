# syntax=docker/dockerfile:1
# Office Server image. Node 24 runs the TypeScript sources directly (no build step); the process runs as the
# unprivileged `node` user; state lives in /data. Build from the repository root (the image also needs spec/v0):
#   docker build -f server/Dockerfile -t agent-office-server .
# Run with your own office.yaml:
#   docker run -p 8080:8080 -v ./office.yaml:/config/office.yaml:ro -v office-data:/data \
#     -e GITHUB_TOKEN -e OFFICE_CONFIG=/config/office.yaml agent-office-server

FROM node:24-alpine AS deps
WORKDIR /app/server
RUN corepack enable && corepack prepare pnpm@10.34.5 --activate
COPY server/package.json server/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod --ignore-scripts

FROM node:24-alpine
ENV NODE_ENV=production \
    OFFICE_SPEC_DIR=/app/spec/v0 \
    OFFICE_DATA_DIR=/data \
    OFFICE_CONFIG=/config/office.yaml \
    OFFICE_OVERRIDES_FILE=/data/office.overrides.yaml \
    PORT=8080
WORKDIR /app/server
COPY --from=deps /app/server/node_modules ./node_modules
COPY server/package.json server/LICENSE server/DEPENDENCIES.md ./
COPY server/src ./src
COPY server/rules ./rules
COPY server/catalog ./catalog
COPY server/schema ./schema
COPY server/examples ./examples
COPY spec/v0 /app/spec/v0
RUN mkdir -p /data /config && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "src/main.ts", "--host", "0.0.0.0"]
