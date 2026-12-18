# Sign-in

Offices use the organization's own identity provider (Google, Okta, Microsoft Entra ID, Keycloak, any OpenID
Connect provider), or GitHub through the office itself (see "Offices that sign in with GitHub" below). The Office
Server never sees passwords.

## Native apps: OpenID Connect, Authorization Code with PKCE

1. The user types the server URL. The client reads `/.well-known/agent-office`: `auth.issuer`, `auth.client_id`,
   `auth.scopes`.
2. The client reads `<issuer>/.well-known/openid-configuration` and signs in in the system browser:
   - desktop: an Authorization Code flow with PKCE (S256) and a loopback redirect
     `http://127.0.0.1:<random port>/callback` (RFC 8252),
   - phones: sign-in with a code, the device authorization grant (RFC 8628), when the provider offers it (see
     below). Phones without it use the loopback redirect too.
3. The client gets its tokens at the token endpoint (no client secret: a public client) and keeps the refresh
   token in the OS keychain (macOS/iOS Keychain, Android Keystore, Windows Credential Manager).
4. The client sends the **access token** (or the ID token when the provider issues opaque access tokens; the
   server's config says which) as a bearer token.

## Phones: sign-in with a code

A phone app cannot count on the browser coming back to it: the app has no claimed link it can receive, and iOS
takes back the listening address of an app in the background. So phones use the device authorization grant
(RFC 8628):

1. The app posts `client_id`, `scope` (and `audience` when discovery gives one) to the provider's
   `device_authorization_endpoint`.
2. It shows the `user_code` and opens `verification_uri_complete` (the page with the code filled in; else
   `verification_uri`) in the browser. The person signs in there and checks that the page shows the same code.
   They can also type the code on another device, at `verification_uri`.
3. The app asks the token endpoint (`grant_type=urn:ietf:params:oauth:grant-type:device_code`) every `interval`
   seconds (5 when the provider gives none): `authorization_pending` asks again, `slow_down` adds 5 seconds,
   `access_denied` and `expired_token` end it. No answer (the phone offline for a moment, or the app in the
   background) asks again until the code runs out.
4. The tokens are checked as in the browser sign-in (the ID token's issuer and audience; a sign-in with a code has
   no nonce).

The provider must let the office's client use this grant (Okta: the "Device Authorization" grant type; Microsoft
Entra ID: "Allow public client flows"; Keycloak: "OAuth 2.0 Device Authorization Grant"). Discovery's
`auth.device_grant` says what the office knows:

- `true`: phones sign in with a code.
- `false`: phones never do (they use the loopback redirect).
- absent: phones sign in with a code when the provider's metadata lists a `device_authorization_endpoint`. When the
  provider refuses to start one for this client (an OAuth error, such as `unauthorized_client`), the app signs in
  in the browser instead.

A computer signs in with a code only when the person asks for it (`--sign-in=code`), for example on a computer
whose browser is not theirs.

## Android: a Custom Tab that comes back to the app

The Android app can take one link back: its own private-use scheme, the app's package name
(`dev.agentontheboard.client:/oauth/callback`, RFC 8252 7.1). When discovery says `auth.app_redirect: true`, it
signs in with Authorization Code and PKCE (S256), with that return address, in a Custom Tab (the browser's own tab,
over the app): at the end the browser hands the code back to the app, the tab closes and the app opens the world.
The app checks `state` and `iss` as for the loopback, and only it can trade the code (PKCE).

- The provider must take that exact return address for the apps' `client_id` (Okta, Microsoft Entra ID and
  Keycloak take custom schemes for native apps; a hosting service's own provider sets it for its worlds). The
  office says so in its config: `auth.app_redirect: true`.
- Without it, the Android app signs in with a code as above; its pages open in a Custom Tab too. Other apps ignore
  `app_redirect`.
- Android may end the app while the browser is in front, and then starts it anew with the sign-in that comes back. The
  verifier went with the app that waited, and it is never written to the phone, so that code is worth nothing. But the app
  has a note: the office's address and name, the time, and the SHA-256 of the `state`. A link with that `state` is the
  answer to the person's own press, so the app begins the sign-in again by itself, once, and the browser, which knows the
  person by now, lets it through. Any other link starts nothing. The note goes when the office is open, when the person
  stops or chooses another office, and after an hour.

## What the apps do

- The address a person types becomes the office's base URL (`https://` is added; plain `http` only for an office
  on this computer, for tests). The app reads discovery there.
- The app sends a sign-in only to endpoints on the office's own host, over `https` or `wss`. Discovery that lists an
  endpoint on another host, or a plain one, is refused.
- The provider must use `https` (plain `http` only on this computer, for tests) and offer PKCE with S256. The app
  checks `state`, the `iss` parameter when the provider sends it (RFC 9207), and the ID token's issuer, audience
  and nonce.
- Keep `offline_access` in `auth.scopes` (the server's default): with a refresh token the app stays signed in
  between starts. Without one, people sign in at each start.
- The refresh token is kept by the operating system: on macOS in the login keychain (one item per office, service
  `agent-office`, account = the office's base URL); on Windows encrypted with the person's Windows data protection
  key (DPAPI, as Microsoft's own sign-in library keeps its token cache), in a file in the app's data folder that
  only that Windows account can read. Phones keep none yet (the iOS Keychain and the Android Keystore need a native
  plugin): they sign in with a code at each start. Tokens never go into logs or the app's settings, and never into
  a file unencrypted.
- Tokens are renewed a minute before they end (at three quarters of a short lifetime), and the live socket is
  opened again with the new one. When the provider refuses the refresh token, the app forgets it and asks the
  person to sign in again.
- An office that a hosting service runs (discovery names its `hub`, [transport.md](transport.md)): the app's menu has
  **Sign out**. It forgets the app's sign-in for every office of that provider (`auth.issuer`) on this device, their
  refresh tokens and nothing else, and goes back to its first screen. It also revokes the open office's refresh token
  at the provider (RFC 7009, at the metadata's `revocation_endpoint`, the token in the request's body), without
  waiting for the answer: a failure does not stop the sign-out, and the app's log never holds the token. The person's
  browser may still be signed in at the provider, which would then answer for the same account at once; so the next
  sign-in there carries `prompt=select_account` (OpenID Connect Core 3.1.2.1), until a sign-in goes through: the
  provider asks which account to use. The same after the provider refused the account (`access_denied`, a person who
  is not in that office, say): it may be the wrong one. That holds also when the refusal comes back to an app that the
  phone ended behind the browser: the app's note of that sign-in names the provider, and the answer's `iss` must name
  it too. Any other office has no Sign out in the app (Another office leaves it, and keeps its sign-in), and its
  sign-ins never carry `prompt`.
- Local tests: `server/tools/dev-issuer.ts` is a provider that signs one configured person in without a password,
  in the browser or with a code. It listens on 127.0.0.1 only and must never stand in for a real provider.

## Offices that sign in with GitHub

An office set up in the browser (`auth.type: github` in its config) is its own OpenID Connect provider. People prove
who they are with GitHub (the user authorization of the office's GitHub App), and the office gives the apps their
tokens. For the apps nothing changes: discovery describes an `oidc` office whose issuer is the office itself.

```json
"auth": {
  "type": "oidc",
  "issuer": "https://office.example.com",
  "client_id": "agent-office-app",
  "scopes": ["openid", "profile", "offline_access"],
  "device_grant": true,
  "provider": "github"
}
```

`provider` only says who checks the person; an app may show it ("Sign in with GitHub") and must not depend on it.
`device_grant` is `false` when the office's operator turned sign-in with a code off (`auth.github.device_grant:
false`); the metadata then lists no `device_authorization_endpoint`.

The office serves:

| Path | What |
|------|------|
| `GET /.well-known/openid-configuration` | the metadata (`issuer` = the office's address) |
| `GET /oauth/authorize` | Authorization Code with PKCE, `S256` only. The answer carries `iss` (RFC 9207). |
| `POST /oauth/token` | `authorization_code`, `refresh_token`, `urn:ietf:params:oauth:grant-type:device_code`; a public client (no secret) |
| `POST /oauth/device_authorization`, `GET/POST /oauth/device`, `POST /oauth/device/confirm` | sign-in with a code: the page where the person types it, and the approve step after GitHub |
| `GET /oauth/jwks` | the public key (ES256) |
| `POST /oauth/revoke` | ends a sign-in (RFC 7009) |

Rules:

- Return addresses are exact: a loopback `http://127.0.0.1:<port>/callback` or `http://[::1]:<port>/callback` (any
  port, RFC 8252; `localhost` is not one), or the office's own `/admin` page. Anything else gets an error page and
  is never redirected to.
- Only members of the GitHub organization (or, for a personal account, its owner) get in. A person is a GitHub
  account, found by its numeric id (`identities.github_id`), not by its login: GitHub frees a login when its owner
  renames the account, so a login whose id differs is refused, and a renamed person stays the same person. A
  member who is not in `people` yet is added at their first sign-in (`auth.github.add_members`, on by default;
  setup turns it off when the admin leaves anyone out).
- Codes live 60 seconds and work once; a code used twice ends the sign-in it started. A sign-in that leaves for
  GitHub must come back in the same browser within 10 minutes; a browser keeps one such sign-in, and a newer one
  replaces it.
- Access tokens are JWTs signed with ES256 (`typ: at+jwt`, audience `agent-office`) and live 10 minutes. The ID token
  has the app's `client_id` as audience and carries the `nonce`. An admin can end all of a person's sign-ins at
  once; their access tokens stop then too, and their live sockets close (`4401`).
- Refresh tokens are random, kept only as hashes, and rotate: each refresh gives a new one. The same one sent again
  within 60 seconds from the same address (an IPv6 /64 counts as one), while its successor is unused, gets that same
  successor (the app's answer was lost, or it sent two at once). Behind a proxy the office does not trust, where
  every caller has the proxy's address, there is no such window. Any other use of a spent one ends the whole sign-in
  and its tokens (someone copied it). They run out after 30 days unused; a sign-in lasts at most 180 days. A
  refresh asks GitHub again, at most every 10 minutes, whether the person is still a member; when GitHub does not
  answer, a day after the last yes the office answers `503 temporarily_unavailable` (the app tries again later).
- Sign-in with a code: the user code has eight letters without vowels (`XXXX-XXXX`) and the interval is 5 seconds.
  The office gives no `verification_uri_complete`: the person types the code at `verification_uri`, so a link with
  a code that someone else sends does nothing by itself. Back from GitHub, a page names the person, the code, and
  when and from which address the app asked; nothing happens until they approve (`access_denied` when they deny).
- The office's own forms (setup, the code page, the approve step) refuse a post whose `Origin` is another site's or
  `null`. Their pages send `Referrer-Policy: same-origin`: under `no-referrer` a browser may send `Origin: null` on
  them.

## The office's own pages with an identity provider

The office in a browser (`/play`) and the board page (`/board`) sign people in through the office's identity
provider when the office's config names the pages' client, `auth.web_client_id`. Without it these pages offer the
apps only.

- The pages are one client of the provider, of their own (not the apps' `client_id`): Authorization Code with PKCE
  (S256) and a state, with the return addresses `<office>/play/callback` and `<office>/board/callback`. A public client
  by default; with `auth.web_client_secret_env` a confidential one that says who it is with HTTP Basic.
- The office trades the code itself at the provider's token endpoint and checks the access token as it checks the
  apps' (the person, `403` for someone who is not a member). With `auth.token: id` it checks the ID token instead,
  whose audience is the pages' client (`auth.web_client_id`), as the apps' ID tokens have the apps' `client_id`. An
  answer that names another issuer (RFC 9207 `iss`) is refused.
- The page session lives in an `HttpOnly`, `SameSite=Lax` cookie (with the `__Host-` prefix on https) for at most
  7 days; the office keeps the provider's tokens sealed (AES-256-GCM, with a key of the office's own), under the hash
  of the cookie's id.
- `POST /play/token` (the same guards as with GitHub: this office's `Origin`, `Sec-Fetch-Site`, the app's header)
  answers with the provider's own access token. With less than two minutes left, the office first renews it with the
  refresh token, one renewal at a time per session. A refused renewal ends the page session (`401 signed_out`); a
  provider that does not answer gives `503 temporarily_unavailable` and the session stays. The board page asks the
  provider again (a renewal) at most every 10 minutes, and forgives a provider out of reach for a day.
- The answer of `POST /play/token`, with GitHub and with a provider, also names the person the token is for (`person`,
  their id, as in the feed's `viewer`), so the app sees when this browser was signed in as someone else in another tab:
  it then sends nothing that the first person wrote or pressed, and loads the whole feed again as the second person's.
- Tokens of the pages' client never open the admin page's API (`403`): the browser can do what the board page and
  the apps can, never more. A token's client is its `client_id` (RFC 9068), `azp`, `cid` (Okta) or `appid`
  (Microsoft Entra ID's v1 tokens), or an ID token's one audience. While the pages have a client of their own, a token
  that names no client cannot show it is not theirs, so it never opens the admin page's API either (`403`; the server
  says so once in its log). With such a provider, have it put the client in its access tokens, or use
  `auth.token: id`.
- Signing out ends the page session, revokes its refresh token at the provider (RFC 7009, when the provider lists a
  `revocation_endpoint`; the pages' client says who it is there as at the token endpoint, with HTTP Basic when it
  is confidential), and closes the live sockets of that sign-in at once. A refused revocation is logged, and the page
  session ends all the same. A live socket's sign-in is the token's `sid` with its client.

Two more settings suit a hosting service that runs the provider next to its offices:

- `auth.add_members: true`: someone the provider signs in who is not in `people` yet is added at their first sign-in,
  by the sign-in's identity (`person_claim`, under `match`), named from the `name` claim, else the email address's
  part before the `@`, unless the world is full ([model](model.md#joining-and-a-full-world)). The provider then
  decides who may sign in.
- `auth.backchannel_url`: where the server itself calls the provider (its metadata, keys and token endpoint), when
  that is not the issuer's address. An address on the issuer's origin goes to the same path at the back channel;
  browsers and apps still use the issuer.

## Server side

- The server validates tokens against the issuer's JWKS: signature, `iss`, `aud`, `exp`, `nbf` (an office that signs
  in with GitHub checks its own tokens the same way).
- It maps the token to a person with its identity config (by `email`, `sub` or a configured claim), and refuses
  people who are not members of the office (`403`), or adds them (`auth.add_members`, above).
- Admins (a configured group claim or list) may open the admin page and edit `office.yaml`.

## Demo offices

A server may set `auth.type: none` for a public read-only demo. It must not expose real team data that way.
