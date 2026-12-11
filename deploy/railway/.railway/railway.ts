// Agent Office: one Office Server on Railway, as code (Railway's Infrastructure as Code). deploy/railway/README.md
// has the steps: in deploy/railway, `npm ci`, `railway init` (or `railway link`), then `railway config apply`.
// - The service builds from server/Dockerfile in the repository below.
// - Its data (the store, the keys and the office.yaml that setup writes) is on the volume office-data at /data.
//   Railway mounts volumes for root: RAILWAY_RUN_UID=0 starts the image as root, and the image's start gives /data
//   to its node user and runs the server as that user.
// - Railway's proxy is in front of it, so OFFICE_TRUST_PROXY is 1. Its edge sets X-Real-IP to the caller's address
//   (for a call from Cloudflare's network it copies the call's CF-Connecting-IP there, which a Cloudflare Worker can
//   choose: the office counts any call that carries CF-Connecting-IP as the edge's address).
// - The public address: the image's start takes RAILWAY_PUBLIC_DOMAIN when OFFICE_PUBLIC_URL is not set. Generate
//   the domain (railway domain), then deploy again. For your own domain, set OFFICE_PUBLIC_URL.
import { defineRailway, github, project, service, volume } from 'railway/iac';

// the repository to build: the public one, or your fork (owner/name)
const REPO = 'nanocoai/agentontheboard';

export default defineRailway(() => {
  const data = volume('office-data', { sizeMB: 1024 });
  const office = service('agent-office', {
    source: github(REPO, { branch: 'main' }),
    build: { builder: 'DOCKERFILE', dockerfilePath: 'server/Dockerfile' },
    healthcheck: '/healthz',
    deploy: { requiredMountPath: '/data' },
    env: {
      OFFICE_TRUST_PROXY: '1',
      OFFICE_CLIENT_IP_HEADER: 'X-Real-IP',
      RAILWAY_RUN_UID: '0',
      PORT: '8080',
    },
    volumeMounts: { '/data': data },
  });
  return project('agent-office', { resources: [office, data] });
});
