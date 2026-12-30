# Agent Office on your own machine

One Office Server with Docker Compose, and Caddy in front of it for HTTPS: Caddy gets a free certificate from Let's
Encrypt and renews it. It takes about 15 minutes.

## Before you start

- A machine with Docker (Compose v2) that the internet reaches on ports 80 and 443: open them in its firewall, and
  in your cloud's security group if it has one.
- A domain name for the office. At your DNS provider, add an A record that points the name (say
  `office.example.com`) to the machine's public IP address. Remove any old AAAA record for the name, unless it
  points to this machine's IPv6 address.

## Deploy

1. On the machine, with your name in place of `office.example.com`:

       git clone --depth 1 https://github.com/nanocoai/agentontheboard
       cd agentontheboard/deploy/compose && echo OFFICE_DOMAIN=office.example.com > .env
       docker compose up -d --build && docker compose logs -f office

   The first build takes a few minutes. Then the log of the office runs along; Ctrl+C ends the log, not the office.
2. The log shows one line:

       Open https://office.example.com/setup?code=BCDF-2345 to set up your office

   Open it and do the setup ([docs/self-hosting.md](../../docs/self-hosting.md), step 3). `docker compose logs office`
   shows it again.

Caddy gets the certificate within a minute or two of the start. Until the address works, the office's log says
what is missing, from about a minute after the start: no DNS record yet, nothing answering on the ports, or no
certificate yet. `docker compose logs caddy` says why Caddy has no certificate (look for `challenge failed` or
`could not get certificate`). The [troubleshooting list](../../docs/self-hosting.md#troubleshooting) has each
message.

Lost the link, or opened it in the wrong browser? `docker compose restart office`: the server prints a new link,
and the answers so far are kept.

## What it sets

- the volume `office-data` at `/data`: the store, the keys and the `office.yaml` that setup writes;
- `OFFICE_PUBLIC_URL=https://<OFFICE_DOMAIN>`;
- `OFFICE_TRUST_PROXY=1`: only Caddy publishes ports, so every call to the server comes through Caddy. Caddy puts
  the caller's address in `X-Forwarded-For` and drops a caller's own entries, so the office reads it there;
- the server read-only, with no Linux capabilities, restarted when it stops.

## Update

Make a backup first. Then `git pull` and `docker compose up -d --build`.

## Back up

The volume is `agent-office_office-data`. Stop the server, copy the folder, and start it again:

    docker compose stop office
    docker run --rm -v agent-office_office-data:/data:ro -v "$PWD":/backup alpine tar -czf /backup/office-data.tgz -C /data .
    docker compose start office

The copy holds the office's keys: keep it private.

## Your own proxy instead of Caddy

Leave out the `caddy` service, publish the server's port to your proxy only (for example
`ports: ["127.0.0.1:8080:8080"]` on `office`), and keep `OFFICE_TRUST_PROXY=1` only if every call comes through
your proxy. [docs/self-hosting.md](../../docs/self-hosting.md#behind-your-own-proxy) says what the proxy must send
and how to tell the office where it puts the caller's address.

## The published image

Once `ghcr.io/nanocoai/agentontheboard-server` is published, use it instead of a build: on `office`, replace
`build` and `image` with `image: ghcr.io/nanocoai/agentontheboard-server:latest`. Update with `docker compose pull`
and `docker compose up -d`.
