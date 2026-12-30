# Host your own office by hand

Most offices are set up in the browser: deploy the server, open the setup link it prints, and click through
([self-hosting.md](self-hosting.md)). This page writes `office.yaml` by hand instead, for what the setup does not
offer: sign-in with your own identity provider (OpenID Connect), a GitHub token instead of the office's GitHub App,
webhook and REST sources. The server's README ([server/README.md](../server/README.md)) has every option; this page
is the path through them.

You need:

- a computer that runs Docker and that the team's apps can reach over HTTPS (a small cloud machine is enough: one
  process, one SQLite file);
- an OpenID Connect identity provider (Google, Okta, Microsoft Entra ID, Keycloak, ...) where you can register an
  app;
- for the work on GitHub, one of two: a token that can read the repositories you want to count, or no token at all and
  GitHub tells the office itself ([below](#github-without-a-token)).

## 1. Build the image

From the top folder of this repository:

    docker build -f server/Dockerfile -t agent-office-server .

To see an office first, run the demo (made-up people, no sign-in) and open `http://localhost:8480/v0/feed`:

    docker compose -f server/compose.yaml up --build

## 2. Register the app with your identity provider

Register one **public client** (no client secret) that uses the Authorization Code flow with PKCE:

- redirect URIs: `http://127.0.0.1/callback` (the apps listen on a loopback address, any port, as RFC 8252 says)
  and `https://<your office>/admin` (the admin page);
- scopes: `openid email profile offline_access` (`offline_access` keeps people signed in between starts);
- for phones, allow the device authorization grant (Okta: "Device Authorization"; Microsoft Entra ID: "Allow public
  client flows"; Keycloak: "OAuth 2.0 Device Authorization Grant"). Without it, phones use the loopback redirect.

[spec/docs/auth.md](../spec/docs/auth.md) explains what the apps do with it.

## 3. Write office.yaml

Start from [server/examples/office.example.yaml](../server/examples/office.example.yaml). The parts that matter
first:

```yaml
office:
  id: acme
  name: Acme Office
  timezone: Europe/Berlin
  work_hours: { days: [mon, tue, wed, thu, fri], start: "09:00", end: "18:00" }
  layout: { ref: "default:studio", floors: [ground] }

people:
  - id: alice
    kind: human
    name: Alice Example
    joined_at: "2026-01-12T09:00:00Z"
    avatar: { cast: "default:bot-mint" }
    identities: { email: alice@example.com, github: alice-gh }
  # an agent: its work pays its owner
  - { id: alice-reviewer, kind: agent, name: Reviewer, owner: alice, identities: { github: alice-review-bot } }

sources:
  - id: github
    type: github
    token_env: GITHUB_TOKEN
    repos: [web, api]
    options: { org: example-org }

auth:
  type: oidc
  issuer: https://login.example.com
  client_id: agent-office
  scopes: [openid, email, profile, offline_access]
  redirect_uris: ["https://office.example.com/admin", "http://127.0.0.1/callback"]
  person_claim: email

admins: [alice]

server:
  public_url: https://office.example.com
  cors_origins: ["https://office.example.com"]
  trust_proxy: true
```

- **People**: `identities` tie each person to their names in the sources and to the sign-in (`person_claim:
  email` matches `identities.email`). Names the server sees but cannot map show up on the admin page.
- **The office in a browser** (its page at `/world`, the app's at `/play`, and the board): give the office's own
  pages a client of their own at your identity provider (return addresses `https://office.example.com/play/callback`,
  for `/world` too, and `https://office.example.com/board/callback`) and name it in `auth.web_client_id`. Without it,
  people open the office in the app.
- **Sources**: tokens and secrets never go in the file. Each source names the environment variable that holds
  its token. A fine-grained GitHub token needs read access to pull requests, issues and metadata of the
  repositories.
- **Privacy**: a private repository's items show their points to everyone, but their text only to its readers
  ([spec/docs/privacy.md](../spec/docs/privacy.md)).
- **Rules and the shop**: the defaults are in `server/rules/default.yaml` and `server/catalog/default.yaml`; set
  only what differs under `rules` and `shop`.

Check the file before you start the server:

    docker run --rm -v ./office.yaml:/config/office.yaml:ro agent-office-server node src/main.ts --check

## GitHub without a token

If GitHub can reach your office (`https://office.example.com`), it can tell the office itself when a pull request is
merged or reviewed. There is no GitHub App, no token and no access to your code. GitHub signs each message with a secret
that you make (`openssl rand -hex 32`) and give to the office in its environment, for example as `GITHUB_HOOK_SECRET`. The
source is one line:

```yaml
sources:
  - { id: github, type: github-hook, secret_env: GITHUB_HOOK_SECRET, options: { org: example-org } }
```

Then make the webhook on GitHub, for one repository (you need admin access to it) or for a whole organization (you need
to be an owner):

1. On GitHub: the repository's (or the organization's) **Settings**, **Webhooks**, **Add webhook**.
2. **Payload URL**: `https://office.example.com/hooks/github`. **Content type**: `application/json`. **Secret**: the same
   one.
3. **Let me select individual events**: tick **Pull requests** and **Pull request reviews**, and untick **Pushes**.
4. **Add webhook**. GitHub says hello to the office at once: its page shows the answer under **Recent Deliveries**, and the
   office's admin page (`/admin`) the time of the last message.

The office counts what happens from then on, not what happened before. Of a pull request it keeps the number, title,
address, labels, names and times. The text, the comments and the code are never kept. In a private repository everybody
sees that something was merged, and the title only if you say so (`private_titles: true` in the options).

## 4. Run it

    docker run -d --name office --restart unless-stopped -p 8080:8080 \
      -v ./office.yaml:/config/office.yaml:ro -v office-data:/data \
      -e GITHUB_TOKEN agent-office-server

- The image runs as an unprivileged user. `office.yaml` can be read-only: the server keeps its state in `/data`
  (the database, and the admin page's edits in `/data/office.overrides.yaml`).
- Put it behind a reverse proxy that serves HTTPS on your office's address (Caddy, nginx, a cloud load balancer),
  and keep `server.public_url` and `trust_proxy` in step with it. Behind a platform's proxy, or more than one, also
  say where the caller's address is (`client_ip_header` or `proxy_hops`:
  [self-hosting.md](self-hosting.md#how-the-office-finds-each-callers-address)). The live socket (`/v0/live`) needs
  WebSocket upgrades through the proxy.
- `GET /healthz` answers 200 when the server is up (the image's health check uses it).

## 5. Open the office

In a browser: `https://office.example.com/world`, on a computer or a phone, with nothing to install (with
`auth.web_client_id`, see above). The invite page, `https://office.example.com/join`, has a button to it. For a padel or a
soccer club that page is the club ([clubs.md](clubs.md): what its `office.yaml` says).

In the app, type the office's address (`office.example.com`) on the connect screen and sign in. The Mac menu bar
companion ([companion/mac](../companion/mac)) signs in the same way.

## Keep it running

- **Back up `/data`.** It holds the ledger (coins, XP, purchases) and the admin page's edits. Back it up before
  every upgrade.
- **Upgrade** by building or pulling a new image and starting it on the same `/data` volume.
- **The admin page** (`https://<your office>/admin`, admins only) shows each source's last sync, maps unknown
  names to people and changes rules; its edits survive restarts.
- **More sources**: a webhook source takes signed events from any tool, a REST source polls an endpoint, and
  connector plugins add new tools ([connectors.md](connectors.md)).
