# Agent Office on Railway

One Office Server as a Railway service, built from `server/Dockerfile`, with a volume for its data. The setup is
code: `.railway/railway.ts`, Railway's Infrastructure as Code (Railway marks its TypeScript package as a beta). You
need the Railway CLI (5.42.1 or newer) and Node.js 22 or newer. It takes about 10 minutes.

## Deploy

In this folder (`deploy/railway`):

1. `npm ci` (Railway's TypeScript builders, which `.railway/railway.ts` uses, at the versions in
   `package-lock.json`).
2. `railway login`, then `railway init` for a new project (or `railway link` for one you have).
3. `railway config plan` shows what it makes, and `railway config apply` makes it (it asks you to confirm): the
   service `agent-office`, the volume `office-data` at `/data`, and its variables.
4. `railway domain --service agent-office` gives the service its address (`https://<name>.up.railway.app`): a
   Railway service has none until you make one. Then `railway redeploy --service agent-office`, so that the server
   starts with that address.
5. `railway logs --service agent-office` shows one line (in Railway's dashboard: the service, then its newest
   deployment):

       Open https://<name>.up.railway.app/setup?code=BCDF-2345 to set up your office

   Open it and do the setup ([docs/self-hosting.md](../../docs/self-hosting.md), step 3).

Lost the link, or opened it in the wrong browser? `railway redeploy --service agent-office`: the server starts again
and prints a new link, and the answers so far are kept.

The service builds the repository named in `REPO` at the top of `.railway/railway.ts`: the public one. To build
your fork, put its name there.

## Your own domain

Do this before you open the setup link: the GitHub App that the setup makes is made for one address.

1. `railway domain office.example.com --service agent-office`, then add the DNS record that Railway shows for it at
   your DNS provider. Railway's certificate can take up to an hour.
2. Add `OFFICE_PUBLIC_URL: 'https://office.example.com'` to the service's `env` in `.railway/railway.ts`, then
   `railway config apply` and `railway redeploy --service agent-office`.
3. Once it has deployed again, the logs have the setup link with your domain.

## What it sets

- the volume `office-data` (1 GB) at `/data`, and deploys need it there (`requiredMountPath`);
- `RAILWAY_RUN_UID=0`: Railway's volumes belong to root, so the image starts as root, gives `/data` to its `node`
  user and runs the server as that user;
- `OFFICE_TRUST_PROXY=1`: Railway's proxy is in front of the server;
- `OFFICE_CLIENT_IP_HEADER=X-Real-IP`: Railway's edge sets this header to the caller's address. For a call from
  Cloudflare's network the edge copies the call's `CF-Connecting-IP` into it, which a Cloudflare Worker can choose,
  so the office counts any call that carries `CF-Connecting-IP` as the edge's address;
- `PORT=8080` and the health check `/healthz`.

The office's address is Railway's `RAILWAY_PUBLIC_DOMAIN`, unless you set `OFFICE_PUBLIC_URL`: the image's start
uses it. Without a domain, the server says so in its log.

## Update and back up

Make a backup first: on the service's **Backups** tab, back up the volume now, or on a schedule (daily, weekly or
monthly); `railway volume files download` copies a file from it. Railway builds the repository's new commits; to
choose when to update, build from your fork and update the fork when you want.

## If something goes wrong

The setup's pages and the server's log say what happened and what to do next. The
[troubleshooting list](../../docs/self-hosting.md#troubleshooting) has each message.

## A "Deploy on Railway" button

A button needs a Railway template, made in Railway's dashboard from this setup. There is none yet.

## The published image

Once `ghcr.io/nanocoai/agentontheboard-server` is published, the service can run it instead of a build: in
`.railway/railway.ts`, use `source: image('ghcr.io/nanocoai/agentontheboard-server:latest')` and leave out `build`.
