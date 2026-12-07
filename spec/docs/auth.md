# Sign-in

Offices use the organization's own identity provider (Google, Okta, Microsoft Entra ID, Keycloak, any OpenID
Connect provider). The Office Server never sees passwords.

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
- Local tests: `server/tools/dev-issuer.ts` is a provider that signs one configured person in without a password,
  in the browser or with a code. It listens on 127.0.0.1 only and must never stand in for a real provider.

## Server side

- The server validates tokens against the issuer's JWKS: signature, `iss`, `aud`, `exp`, `nbf`.
- It maps the token to a person with its identity config (by `email`, `sub` or a configured claim), and refuses
  people who are not members of the office (`403`).
- Admins (a configured group claim or list) may open the admin page and edit `office.yaml`.

## Demo offices

A server may set `auth.type: none` for a public read-only demo. It must not expose real team data that way.
