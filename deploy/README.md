# Deploy an Office Server

Four ways to run one Office Server for your team. Each one builds the server from `server/Dockerfile`, keeps its
data folder (`/data`) on a disk that survives restarts and updates, puts HTTPS in front of it, and tells the server
that a proxy is in front (`OFFICE_TRUST_PROXY=1`) and where that proxy puts each caller's address
([the table](../docs/self-hosting.md#how-the-office-finds-each-callers-address)). Then open the setup link from the
log: [docs/self-hosting.md](../docs/self-hosting.md) has the whole path.

| Where | How | The data folder | The office's address | The setup link |
|---|---|---|---|---|
| [Render](render/README.md) | the "Deploy to Render" button, or `render.yaml` as a Blueprint | a 1 GB disk at `/data` | `https://<name>.onrender.com` | the service's **Logs** |
| [Railway](railway/README.md) | `railway config apply` with `.railway/railway.ts` | the volume `office-data` at `/data` | `https://<name>.up.railway.app` | `railway logs` |
| [Fly.io](fly/README.md) | `fly deploy --config deploy/fly/fly.toml --ha=false` | the volume `office_data` at `/data` | `https://<app>.fly.dev` | `fly logs` |
| [Your own machine](compose/README.md) | Docker Compose, with Caddy for HTTPS | the volume `office-data` | `https://<your domain>` | `docker compose logs office` |

Each README goes step by step, and says how to get a new setup link (a restart), how to use your own domain, and
how to update and back up. When something goes wrong, the setup's pages and the server's log say what happened and
what to do; [the troubleshooting list](../docs/self-hosting.md#troubleshooting) has each message.

## How the server learns its address

The setup link, the GitHub App that setup makes and the sign-in all use the office's public address,
`OFFICE_PUBLIC_URL`. On Render, Railway and Fly.io you do not set it: when it is not set, the image's start takes
the platform's own address (`RENDER_EXTERNAL_URL`, `RAILWAY_PUBLIC_DOMAIN`, or `https://<FLY_APP_NAME>.fly.dev`).
Set it yourself for your own domain, before you open the setup link: the GitHub App is made for one address. The
Compose setup sets it from `OFFICE_DOMAIN`.

## The image

The image runs the server as the unprivileged `node` user (uid 1000) and has a health check on `/healthz`. It
declares no `VOLUME` (Railway refuses an image that does): each template mounts its own volume or disk at `/data`.
Started as root, it gives `/data` to that user (without following any link in it) and then runs as that user:
Railway needs this, because its volumes belong to root. Started as `node` on a folder it cannot write, it stops and
says what to do.

The templates build the image from this repository. A published image (`ghcr.io/nanocoai/agentontheboard-server`)
is planned; each platform's README says how to use it once it is there.
