# Agent Office on Render

One Office Server as a Render web service, built from `server/Dockerfile`, with a 1 GB disk for its data. The
setup is `render.yaml`, a Render Blueprint (the repository's top folder has a copy, where Render reads it). It takes
about 10 minutes, most of it the first build.

## Deploy

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/nanocoai/agentontheboard)

1. Click the button, and sign in to Render. (Or in Render's dashboard: **New**, **Blueprint**, then **Connect** next
   to your copy of this repository.)
2. Render lists what the Blueprint makes: the web service `agent-office` and its disk. Give the Blueprint a name if
   Render asks, and deploy it (**Deploy Blueprint**). The service uses the `starter` instance type: a disk needs a
   paid one.
3. Open the service, and wait until its deploy is **Live** (the first build takes a few minutes).
4. Click **Logs** in the menu on the left. The server prints one line:

       Open https://<name>.onrender.com/setup?code=BCDF-2345 to set up your office

   Open it and do the setup ([docs/self-hosting.md](../../docs/self-hosting.md), step 3).

Lost the link, or opened it in the wrong browser? **Manual Deploy**, **Restart service**: the server prints a new
link, and the answers so far are kept.

## Your own domain

Do this before you open the setup link: the GitHub App that the setup makes is made for one address.

1. On the service's **Settings** page, under **Custom Domains**, press **+ Add Custom Domain**, type the name (say
   `office.example.com`) and press **Save**.
2. At your DNS provider, add the record that Render shows (for a name like `office.example.com`: a CNAME to the
   service's `onrender.com` name), and remove any AAAA record for the name. Back on Render, press **Verify**.
3. Click **Environment** in the menu on the left, then **Edit** and **Add variable**: `OFFICE_PUBLIC_URL`, with the
   value `https://office.example.com`. Save with **Save, rebuild, and deploy**.
4. Once the deploy is live, **Logs** has the setup link with your domain.

## What the Blueprint sets

- the disk `office-data` at `/data`: the store, the keys and the `office.yaml` that setup writes;
- `OFFICE_TRUST_PROXY=1`: Render's proxy is in front of the server;
- `OFFICE_CLIENT_IP_HEADER=CF-Connecting-IP`: Render runs behind Cloudflare, which sets this header to the caller's
  address (Render's `X-Forwarded-For` keeps a caller's own entries, so the office does not read it);
- `PORT=8080` and the health check `/healthz`;
- no automatic deploys: you choose when to update.

The office's address is Render's `RENDER_EXTERNAL_URL`, unless you set `OFFICE_PUBLIC_URL`: the image's start uses
it.

## Update

Make a backup first. Then **Manual Deploy**, **Deploy latest commit**. The service is down for a few seconds while
it restarts (a service with a disk has one instance).

## Back up

Render takes a snapshot of the disk every 24 hours and keeps it for seven days; restore one on the service's
**Disk** page (a restore replaces the whole disk). To copy the data folder to your computer, use the service's
**Shell** or SSH (Render's disk docs show `scp`).

## If something goes wrong

The setup's pages and the server's log say what happened and what to do next. The
[troubleshooting list](../../docs/self-hosting.md#troubleshooting) has each message.

## The published image

Once `ghcr.io/nanocoai/agentontheboard-server` is published, a service can run it instead of a build: in
`render.yaml`, use `runtime: image` with `image: { url: ghcr.io/nanocoai/agentontheboard-server:latest }` in place
of `dockerfilePath` and `dockerContext`.
