# Dependencies

The Office Server keeps its dependencies few and permissive. Versions are pinned in `package.json` and locked in
`pnpm-lock.yaml`. Everything else (HTTP server, SQLite, crypto, tests, TypeScript type stripping) comes from Node 24.

## Runtime

| Package | Version | License | Why |
|---------|---------|---------|-----|
| ajv | 8.20.0 | MIT | JSON Schema validation (office.yaml, webhook documents, actions against `spec/v0`): the validators are made at build time (`tools/validators.ts`), so at run time only ajv's small helpers are used |
| ajv-formats | 3.0.1 | MIT | `date-time`, `uri` and other formats for ajv |
| jose | 6.2.19 | MIT | OIDC: JWT checks against the identity provider's JWKS |
| ws | 8.23.1 | MIT | The live WebSocket at `/v0/live` |
| yaml | 2.9.1 | ISC | Reading `office.yaml`, rules and catalog files |

Pulled in by ajv:

| Package | Version | License |
|---------|---------|---------|
| fast-deep-equal | 3.1.3 | MIT |
| fast-uri | 3.1.9 | BSD-3-Clause |
| json-schema-traverse | 1.0.0 | MIT |
| require-from-string | 2.0.2 | MIT |

## Development only (not in the image)

| Package | Version | License | Why |
|---------|---------|---------|-----|
| typescript | 6.0.3 | Apache-2.0 | `tsc --noEmit` type check (Node runs the sources directly) |
| @types/node | 24.19.4 | MIT | Node types |
| @types/ws | 8.18.2 | MIT | ws types |
| undici-types | 7.24.6 | MIT | pulled in by @types/node |

## Built into Node 24 (no package)

`node:http`, `node:sqlite` (the store), `node:crypto` (HMAC-SHA256 webhook signatures, sha256 pack digests),
`node:test` (tests), type stripping (runs `.ts` files).
