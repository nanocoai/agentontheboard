# Agent Office on Fly.io

One Office Server as a Fly.io app, built from `server/Dockerfile`, with a volume for its data. The setup is
`fly.toml`. You need `flyctl`, signed in (`fly auth login`). It takes about 10 minutes.

## Deploy

From the repository's top folder (the build context):

1. `fly apps create <your-app>` (Fly asks which organization, if you have more than one). The office's address is
   then `https://<your-app>.fly.dev`.
2. Pick a region near your team (`fly platform regions`) and put its code in `primary_region` in
   `deploy/fly/fly.toml`.
3. `fly deploy --config deploy/fly/fly.toml --app <your-app> --ha=false`. The first deploy makes the volume
   `office_data` (1 GB) and one machine (`--ha=false`: the office's data is on one volume, so it runs on one
   machine).
4. `fly logs --app <your-app> --no-tail` shows one line:

       Open https://<your-app>.fly.dev/setup?code=BCDF-2345 to set up your office

   Open it and do the setup ([docs/self-hosting.md](../../docs/self-hosting.md), step 3).

Lost the link, or opened it in the wrong browser? `fly apps restart <your-app>`: the server prints a new link, and
the answers so far are kept.

## Your own domain

Do this before you open the setup link: the GitHub App that the setup makes is made for one address.

1. `fly certs add office.example.com --app <your-app>`. It prints the DNS records to add: add them at your DNS
   provider (A and AAAA records to the app's addresses, or one CNAME; not both).
2. `fly certs check office.example.com --app <your-app>` says when the certificate is ready.
3. Put `OFFICE_PUBLIC_URL = "https://office.example.com"` under `[env]` in `deploy/fly/fly.toml`, and run the
   same `fly deploy` command again.

## What it sets

- the volume `office_data` at `/data`: the store, the keys and the `office.yaml` that setup writes;
- `OFFICE_TRUST_PROXY=1`: Fly's proxy is in front of the server;
- `OFFICE_CLIENT_IP_HEADER=Fly-Client-IP`: Fly's proxy sets this header to the caller's address (on Fly.io the last
  `X-Forwarded-For` entry is the app's own address, the same for every caller);
- HTTPS only, the server on port 8080 and the health check `/healthz`;
- one machine that keeps running: the office keeps live connections open and reads GitHub in the background.

The office's address comes from `FLY_APP_NAME` (`https://<your-app>.fly.dev`), unless you set `OFFICE_PUBLIC_URL`.

## Update and back up

Make a backup first: Fly takes a snapshot of the volume every day and keeps it for 5 days (`fly volumes list --app
<your-app>`, then `fly volumes snapshots list <volume-id>`). Then get the new code (`git pull`) and run the same
`fly deploy` command.

## If something goes wrong

The setup's pages and the server's log say what happened and what to do next. The
[troubleshooting list](../../docs/self-hosting.md#troubleshooting) has each message.

## The published image

Once `ghcr.io/nanocoai/agentontheboard-server` is published, the app can run it instead of a build: in `fly.toml`,
put `image = "ghcr.io/nanocoai/agentontheboard-server:latest"` under `[build]` in place of `dockerfile` and
`ignorefile`.
