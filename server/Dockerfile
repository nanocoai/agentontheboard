# syntax=docker/dockerfile:1.29@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183
# Office Server image. Node 24 runs the TypeScript sources directly (no build step); the process runs as the
# unprivileged `node` user (uid 1000); state lives in /data: mount a volume or a disk there (the image declares no
# VOLUME, which Railway refuses; each platform mounts its own). Build from the repository root (the image also needs
# spec/v0 and the pages of the Tower and the clubs, web/public and web/clubs/public):
#   docker build -f server/Dockerfile -t agent-office-server .
# With no office.yaml the server starts in setup mode and prints a setup link with a code (docs/self-hosting.md):
#   docker run -p 8080:8080 -v office-data:/data agent-office-server
# To look around first, in an office with made-up people (docker/demo.sh):
#   docker run --rm -p 127.0.0.1:8480:8080 agent-office-server demo
# Or run it with your own office.yaml:
#   docker run -p 8080:8080 -v ./office.yaml:/config/office.yaml:ro -v office-data:/data \
#     -e GITHUB_TOKEN -e OFFICE_CONFIG=/config/office.yaml agent-office-server
# The image is Alpine with the node program and its two libraries only: no npm, yarn or corepack. Both base images
# are pinned by digest and must be the same Alpine release (the node image's tag names it).
# The office in a browser (/play, src/play.ts) needs the app's web build, exported from the same commit
# (client/tools/web.mjs; CI does this) and given to the build as the named context "play":
#   docker build -f server/Dockerfile --build-context play=client/build/web -t agent-office-server .
# Without it the image has no web build: /play is off, and the invite page offers the Tower (a club: its page) and the
# apps only.
ARG NODE_IMAGE=node:24-alpine3.25@sha256:c20202e30389495313c0525dea9595a486ff2b09dda6bdf40bf95706e2498a54
ARG ALPINE_IMAGE=alpine:3.25@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc

FROM ${NODE_IMAGE} AS deps
WORKDIR /app/server
RUN corepack enable && corepack prepare pnpm@10.34.5 --activate
COPY server/package.json server/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod --ignore-scripts

FROM ${NODE_IMAGE} AS node

# the web build: empty unless the build is given --build-context play=<the export's folder>
FROM scratch AS play

# packed on the build machine's own platform (no emulation): brotli and gzip copies, and the build's id
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS play-pack
COPY server/docker/pack-play.ts /pack/pack-play.ts
RUN --mount=type=bind,from=play,target=/in node /pack/pack-play.ts /in /out

# the Tower, the office as a page of its own at /world (src/world-page.ts), packed from web/public of the same commit:
# brotli and gzip copies, the build's id and its manifest; a page that is not whole stops the build
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS world-pack
WORKDIR /pack
COPY server/src/page-files.ts server/src/
COPY web/tools/pack.mjs web/tools/
COPY web/public web/public
RUN node web/tools/pack.mjs --out /out

# the pages of a padel and of a soccer club, which open at /world in such a club: each is put together from web/clubs/public
# and web/public (only what it loads) and packed the same way; one that is not whole stops the build
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS clubs-pack
WORKDIR /pack
COPY server/src/page-files.ts server/src/
COPY web/tools/pack.mjs web/tools/
COPY web/clubs/tools/gather.mjs web/clubs/tools/pack.mjs web/clubs/tools/
COPY web/public web/public
COPY web/clubs/public web/clubs/public
RUN node web/clubs/tools/pack.mjs padel --out /out/padel && node web/clubs/tools/pack.mjs soccer --out /out/soccer

FROM ${ALPINE_IMAGE}
COPY --from=node /usr/local/bin/node /usr/local/bin/node
# the node user as in the node image (uid and gid 1000); `node --version` fails the build if the program and this
# Alpine do not match
RUN apk add --no-cache libstdc++ \
 && addgroup -g 1000 node && adduser -u 1000 -G node -s /bin/sh -D node \
 && mkdir -p /data /config && chown node:node /data \
 && node --version
# OFFICE_DOWNLOAD_URL: where the done page and the invite page send people for the apps, the project's page (it lists
# them, "coming soon" until they are published); set your own, or an empty value for no download button.
# OFFICE_PLAY_DIR: the web build the office serves at /play (empty in an image built without one)
# OFFICE_WORLD_DIR: the Tower the office serves at /world; OFFICE_PADEL_DIR, OFFICE_SOCCER_DIR: the page of a padel and of a
# soccer club in its place
ENV NODE_ENV=production \
    OFFICE_SPEC_DIR=/app/spec/v0 \
    OFFICE_DATA_DIR=/data \
    OFFICE_CONFIG=/config/office.yaml \
    OFFICE_OVERRIDES_FILE=/data/office.overrides.yaml \
    OFFICE_DOWNLOAD_URL=https://agentontheboard.dev/#apps \
    OFFICE_PLAY_DIR=/app/play \
    OFFICE_WORLD_DIR=/app/world \
    OFFICE_PADEL_DIR=/app/padel \
    OFFICE_SOCCER_DIR=/app/soccer \
    PORT=8080
WORKDIR /app/server
COPY --from=deps /app/server/node_modules ./node_modules
COPY server/package.json server/LICENSE server/DEPENDENCIES.md ./
COPY server/src ./src
COPY server/docker/start.ts server/docker/chown-tree.ts ./docker/
COPY --chmod=755 server/docker/demo.sh /usr/local/bin/demo
COPY server/rules ./rules
COPY server/catalog ./catalog
COPY server/schema ./schema
COPY server/examples ./examples
COPY spec/v0 /app/spec/v0
COPY --from=play-pack /out /app/play
COPY --from=world-pack /out /app/world
COPY --from=clubs-pack /out/padel /app/padel
COPY --from=clubs-pack /out/soccer /app/soccer
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
# docker/start.ts: a data folder the node user can write and the platform's public address, then src/main.ts
CMD ["node", "docker/start.ts", "--host", "0.0.0.0"]
