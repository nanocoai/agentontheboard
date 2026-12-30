# Host your own office

One Office Server for your team: it reads your team's work on GitHub, scores it and serves the apps. You deploy it,
open the setup link it prints, and click through four short steps. There is no config file to write. It takes about
15 minutes.

## Before you start

- **A GitHub organization, and an owner of it.** The setup makes the office's own GitHub App on the organization,
  and only an owner can make one and install it. Not an owner? Ask one to do the GitHub step with you. For an office
  of one, your personal GitHub account works too.
- **A place to run it**, one of the four below. On Render a disk needs a paid instance type; on your own machine you
  need a domain name.
- **Your own domain** (optional): set it up on the platform, and set `OFFICE_PUBLIC_URL` to it, before you open the
  setup link. The GitHub App that the setup makes is made for one address.

[The whole way as a film](https://agentontheboard.dev/start/#team) takes 30 seconds.

## 1. Deploy

| Where | How | Where the setup link appears |
|---|---|---|
| [Render](../deploy/render/README.md) | [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/nanocoai/agentontheboard) | the service's **Logs** |
| [Fly.io](../deploy/fly/README.md) | `fly deploy --config deploy/fly/fly.toml --ha=false` | `fly logs` |
| [Railway](../deploy/railway/README.md) | `railway config apply` in `deploy/railway` | `railway logs` |
| [Your own machine](../deploy/compose/README.md) | Docker Compose, with Caddy for HTTPS | `docker compose logs office` |

Each keeps the server's data on a disk that survives restarts and updates, and puts HTTPS in front of it. On Render,
Railway and Fly.io the server takes the platform's address by itself. [deploy/](../deploy/README.md) compares the
four.

## 2. Open the setup link

The server prints one line in its log:

    Open https://office.example.com/setup?code=BCDF-2345 to set up your office

Open it in your browser (a phone works too), and do the whole setup in that browser: the link works once, in one
browser. Each start of the server prints a new link and ends the old one; the answers so far are kept.

On your own machine, the log also says when the address cannot work yet (no DNS record, a closed port, no
certificate yet) and what to do: see [Troubleshooting](#troubleshooting).

## 3. Set up

1. **Your office**: its name, time zone and work hours.
2. **GitHub**: pick **An organization** (or **My personal account**), type its name as in `github.com/name`, and
   press **Create the GitHub app**. GitHub shows the new app (read-only: pull requests, reviews, issues, members):
   press GitHub's green **Create GitHub App** button. Then GitHub asks where to install it: pick all repositories
   or only some, and press **Install**. GitHub sends you back to the setup.

   If GitHub's button says **Request** instead of **Install**, GitHub asks the organization's owners by email, and
   the setup says **Waiting for an owner**. When one of them has approved it on GitHub, press **Check again**.
3. **People**: the organization's members, all checked (uncheck anyone). Bots can join as agents.
4. **Sign in** with GitHub: you become the office's first admin.

## 4. Invite your team

The last page has the invite link (`https://office.example.com/join`). Copy it and send it to your team: it opens this
office in the browser. Your team signs in with GitHub.

**Open the office** opens it in the browser, on a computer or a phone, with nothing to install:
`https://office.example.com/world`. It is a quiet house with a floor for each team. Whoever likes the big show chooses the
Tower in the settings, for themselves alone; a link with `?look=tower` opens it that way for whoever follows it.

The page needs the office's `https` address (browsers run it on no other one, but for this computer's own). It is in the
image that is built from this repository, for an office with the theme `office`, which is what the setup makes. A padel
or a soccer club has a page of its own there: [clubs.md](clubs.md).

The **Download Agent Office** button of the app's own page and of the invite page (there it is under **The older app**)
goes to [agentontheboard.dev](https://agentontheboard.dev/#apps), which says that the browser is enough. To send people to
your own builds of the apps instead, set `OFFICE_DOWNLOAD_URL` before the setup; an empty value leaves the button out. The setup writes it into `office.yaml`
as `server.download_url`.

## 5. The admin page

`https://office.example.com/admin` (admins only; the setup's last page links it). From top to bottom:

- **Invite your team**: the invite link to copy, and who can join.
- **People**: who has signed in, and when. **Make admin**, and **End sign-ins** (their apps sign out). When only
  the people listed may join, **Add a person** by their GitHub login. **Remove** takes out a person or agent the
  page added, or a member who came in at their first sign-in (people in `office.yaml` are removed there). What they
  did stays under their id, which nobody new gets: a member who joins again later comes in as someone new.
- **Agents on the board**: **Add agent** gives an agent its own token (shown once) and the command that connects
  Claude Code.
- **Settings**: the office's name, time zone, work hours, whether every member of the organization joins at
  their first sign-in, and how people may look: colours, a logo, a 3D model.
- **GitHub and other sources**: when the office last read GitHub, the last error in plain words, **Sync now**.

The page's edits go to `office.overrides.yaml` in the data folder. `office.yaml` stays as the setup wrote it.

What this page has no switch for, you write in `office.yaml` and start the server again. No rubber chicken, for example, and
no other less gentle ping: `office: { features: { smack: false } }`. The gentle ping stays.

## Updating

Back up first (below). Then deploy the new version on the same disk: Render's **Manual Deploy**, the same
`fly deploy` command, or `git pull` and `docker compose up -d --build`. Railway deploys new commits of the
repository it builds. Each platform's README in [deploy/](../deploy/README.md) has the details.

## Backups

Everything is in the data folder, `/data` in the image:

- the store (`<office>.sqlite`): coins, XP and purchases;
- `secrets/`: the GitHub App's keys and the key that signs sign-ins;
- `office.yaml`, which the setup wrote, and `office.overrides.yaml`, the admin page's edits.

Back up the whole folder, and keep the copy private: it holds keys. Render and Fly.io keep daily snapshots of the
disk, Railway can back up a volume on a schedule, and [deploy/compose](../deploy/compose/README.md#back-up) has the
commands for your own machine.

## Behind your own proxy

To run the image behind your own proxy (nginx, a cloud load balancer), start it with the office's address and the
proxy setting:

    docker build -f server/Dockerfile -t agent-office-server .
    docker run -d --name office --restart unless-stopped -p 127.0.0.1:8080:8080 -v office-data:/data \
      -e OFFICE_PUBLIC_URL=https://office.example.com -e OFFICE_TRUST_PROXY=1 agent-office-server

- Set `OFFICE_TRUST_PROXY=1` before the setup, and only when every call comes through your proxy. The setup then
  writes `server.trust_proxy: true` into `office.yaml`. Without it, every caller has the proxy's address: they all
  share one rate limit, and a sign-in renewal that is sent again ends the sign-in.
- The proxy must set `X-Forwarded-Proto` and `X-Forwarded-Host`, and pass WebSocket upgrades (the apps' live
  connection, `/v0/live`).
- `GET /healthz` answers `{"ok": true, ...}` when the server is up. The image's health check uses it.
- `GET /apple-touch-icon.png` is the app's icon, for a phone's home screen (the pages name it).

### How the office finds each caller's address

The office limits failed tries (setup codes, sign-ins, tokens) per caller, so it must tell callers apart. Behind a
proxy it trusts, it reads the caller's address in one of two ways. Set them before the setup, like
`OFFICE_TRUST_PROXY`; the setup writes them into `office.yaml`.

- **A header that your proxy sets to the caller's address**: `OFFICE_CLIENT_IP_HEADER` (`server.client_ip_header`).
  Use it only when the proxy replaces any copy of that header that a caller sends.
- **Else `X-Forwarded-For`**: the entry that the proxy nearest the caller added. With one proxy that adds the caller
  last (Caddy, nginx with `$proxy_add_x_forwarded_for`), set nothing more. With more proxies in a row that each add an
  entry (a CDN in front of your nginx, say), set how many with `OFFICE_PROXY_HOPS` (`server.proxy_hops`), and make
  sure that callers can reach only the first of them (a caller who skips it could pick its own address). A caller can
  write entries of its own, but only before these.

| Where | The caller's address | Set |
|---|---|---|
| Fly.io | `Fly-Client-IP` (the last `X-Forwarded-For` entry is the app's own address there) | `OFFICE_CLIENT_IP_HEADER=Fly-Client-IP` |
| Render | `CF-Connecting-IP`: Render runs behind Cloudflare, which sets it (Render's `X-Forwarded-For` keeps a caller's own entries). A Cloudflare Worker cannot choose it there: when a Worker calls another Cloudflare site, Cloudflare sets one fixed address | `OFFICE_CLIENT_IP_HEADER=CF-Connecting-IP` |
| Railway | `X-Real-IP`, which Railway's edge sets. But for a call from Cloudflare's network, the edge copies the call's `CF-Connecting-IP` into it, and a Cloudflare Worker that calls a site outside Cloudflare can write any address there. So a call that carries `CF-Connecting-IP` counts as the edge's address (below). Railway does not document `X-Forwarded-For`, so the office does not read it there | `OFFICE_CLIENT_IP_HEADER=X-Real-IP` |
| Caddy (the Compose setup) | the one `X-Forwarded-For` entry: Caddy drops a caller's own (unless you set its `trusted_proxies`) | nothing more |

The templates in [deploy/](../deploy/README.md) set these for you. When the header is missing from a call, or holds
anything but one address, the office uses the connection's address (the proxy's), never a value a caller may have
written, and says so once in its log. It does the same for a call that carries `CF-Connecting-IP` when it reads
another header, because the sender of such a call can choose that address and a platform's proxy may copy it (as
Railway's does). All such calls share one limit, and none of them can use up another caller's. So if you put
Cloudflare's proxy in front of an office on Railway or Fly.io, every call carries `CF-Connecting-IP` and all callers
share one limit: the templates do not cover that setup.

To write `office.yaml` yourself instead of the setup (sign-in with your own identity provider, more sources),
follow [self-hosting-by-hand.md](self-hosting-by-hand.md).

## Troubleshooting

The messages below are the server's own words: find yours, then do what it says.

### In the server's log

- **No `Open https://… to set up your office` line.** The server prints it only while it has no `office.yaml`. Look
  for the newest one (each platform's README says where the log is). Lost it? Restart the server: it prints a new
  link.
- **`setup: OFFICE_PUBLIC_URL is not set, so the link below has this computer's address`** (the link starts with
  `http://localhost` or an internal address). Set `OFFICE_PUBLIC_URL` to the https address your team will use (on
  Railway: give the service a domain, then redeploy) and restart.
- **`setup: office.example.com has no DNS record yet`**. At your DNS provider, add an A record that points the name
  to the server's public IP address. A new record can take some minutes to work.
- **`setup: nothing answers at https://office.example.com`**. Check that Caddy (or your proxy) runs
  (`docker compose ps`), and that the firewall lets in ports 80 and 443.
- **`setup: https://office.example.com did not answer in time`**. The name may point to another machine, or a
  firewall (or your cloud's security group) drops the traffic on ports 80 and 443.
- **`setup: the HTTPS certificate for office.example.com is not ready`**. Caddy gets one by itself once the name
  points to the machine and ports 80 and 443 are open; an old AAAA record for the name can stop it too.
  `docker compose logs caddy` says why it has none yet (look for `challenge failed`).
- **`setup: https://office.example.com answers (HTTP 404), but it is not this office server`** (or `HTTP 200`: a
  server that answers every address). The name points to another server, or `OFFICE_PUBLIC_URL` is not the address
  your team will use.
- **`setup: http://office.example.com redirects to https://office.example.com/setup/ping`**. GitHub sends people back
  to `OFFICE_PUBLIC_URL` itself: set it to the address your team will use (often the one it redirects to) and
  restart.
- **`setup: checked: https://office.example.com reaches this server`**: the setup link can work.

  Each of these checks ends with "If the setup link opens in your browser anyway, ignore this": some networks do not
  let a server reach its own public address. `OFFICE_REACH_CHECK=0` turns the checks off.
- **"The data folder /data cannot be written by this user"**. The volume belongs to another user. Start the image
  as root once (on Railway: `RAILWAY_RUN_UID=0`): it gives the folder to its `node` user and runs as that user.
- **The log warns that `trust_proxy` is off.** Set `OFFICE_TRUST_PROXY=1` before the setup, or
  `server.trust_proxy: true` in `office.yaml`.
- **The log says a call came without one address in `server.client_ip_header`.** The proxy in front does not set
  that header: check the name against [the table above](#how-the-office-finds-each-callers-address), or leave it out
  of `office.yaml` if the proxy adds the caller to `X-Forwarded-For` instead.
- **The log says a call carried `CF-Connecting-IP`, which its sender can choose.** That call came from Cloudflare's
  network (a Cloudflare Worker, or Cloudflare's proxy in front of the office), so it counts as the proxy's address.
  An occasional one is fine. If every call does, Cloudflare is in front of the office: see
  [the table above](#how-the-office-finds-each-callers-address).
- **`source sync failed`**, with an error such as "GitHub did not answer in time" or "This server could not look up
  GitHub". The office tries again by itself; the admin page shows the same error under **GitHub and other
  sources**. If it stays, check that the server can make outgoing HTTPS connections.

### On the setup page

- **"That code is not right."** Copy the newest setup link from the log again (a code has 8 letters and digits).
- **"This setup link is from an earlier start of the server."** The server restarted since (an update, a crash, or
  the platform moved it). Open the newest link in the log: the answers so far are kept.
- **"This setup link was used already, in another browser."** The setup runs in one browser. If that browser is
  yours, go on there. If not, restart the server: it prints a new link, and the setup in the other browser stops.
- **"The setup in this browser has ended."** The server restarted, or the setup was open for more than 12 hours.
  Open the newest link from the log: the answers so far are kept.
- **"This page is open at …, but GitHub sends you back to …"** You opened the setup at another address than the
  one in the link (an IP address, or a second name). Open the link as the log prints it. Or, if your team will use
  this address, set `OFFICE_PUBLIC_URL` to it and restart.
- **"… is a personal account on GitHub, not an organization"**, **"… is an organization"**, or **"GitHub has no
  account named …"**. Check the name as in `github.com/name`. The setup picks the right kind for you: press
  **Create the GitHub app** again.
- **GitHub says the app's name is taken** (on GitHub's page). An app from an earlier try has it. Type another name
  there, or delete the old app on GitHub first.
- **"Waiting for an owner"**. GitHub sent your install to the organization's owners (its button said **Request**),
  and emailed them about it. Tell one of them too: the page has a message to send. Once an owner has approved it on
  GitHub, press **Check again**. "The app is not installed on … yet" means no owner has approved it yet.
- **"GitHub sent you back without an installation"**. Press **Install on GitHub** and, on GitHub's page,
  **Install**. If GitHub's button says **Request**, wait for an owner as above.
- **"GitHub did not hand over the app"**. GitHub made the app, but its keys did not reach the server. Press **Try
  again**. If that fails too, delete the new app on GitHub (it is not used: the organization's **Settings**,
  **Developer settings**, **GitHub Apps**, the app, **Advanced**, **Delete GitHub App**), then start the GitHub
  step again: the next app gets a number in its name.
- **"Installed somewhere else"**. On GitHub's install page, pick the account you typed in the setup.
- **"GitHub sent you back here, but the setup is not open in this browser."** GitHub's page opened in another
  browser (another app, or another person's computer). Go on in the browser where the setup is open, and press
  **Check again** there. An owner who approved the install for you sees this page too: nothing more to do.
- **"Not a member"**: GitHub signed you in with an account that is not a member of the organization. Sign out on
  github.com (or switch accounts there), then press **Try again** and sign in.
- **"The sign-in was cancelled"**: press **Try again**.
- **"This page is too old"** or **"That form came from another site"**: reload the setup page and try again.

### After the setup

- **"Setup is done and locked."** The office is set up. Use the admin page (`/admin`) to invite people, add agents
  and change the settings.
- **"Only the office's admins can open this page."** An admin makes you one: on the admin page, **People**, **Make
  admin**.
- **"You are not in this office yet. Ask an admin to add you."** (at sign-in). Only the listed people may join. An
  admin adds you on the admin page (**People**, **Add a person**), or turns on "Every member … joins at their first
  sign-in" under **Settings**.
- **"Only members of … can sign in to this office."** An owner of the organization invites the person to it on
  GitHub first.
- **The office moved to a new address.** Its GitHub App was made for the old one. Set the new `OFFICE_PUBLIC_URL`,
  remove `/data/office.yaml`, restart and go through the setup again: its GitHub step offers to start over with a
  new app ([server/README.md](../server/README.md#set-up-in-the-browser) has the details).
