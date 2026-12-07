# Agent Office Companion (Mac menu bar)

A small Mac app that lives in the menu bar and keeps an eye on your office while the 3D app is closed:

- **Waiting on you**: the asks that wait on you, oldest first, with who asked and how long ago. The menu bar icon
  shows how many there are.
- **A notification** when someone starts waiting on you (not for asks that were already there).
- **Your coins and level**, with the progress to the next level.
- **Who is in**: the people and agents working or around now, with what they are doing.
- **Open Agent Office** opens the 3D app (bundle id `dev.agentontheboard.client`) when it is installed.

It reads the same Office Server as the app (`spec/`): discovery, sign-in, then the feed every 30 seconds
(`GET /v0/feed?since=<cursor>`, only what changed). It does not open the live socket, so it never shows you as
watching the office, and it sends no actions.

## Sign-in

As the app does (`spec/docs/auth.md`): OpenID Connect with PKCE in your browser, back to a loopback address
(`http://127.0.0.1:<port>/callback`) open for that sign-in only. The companion has its own sign-in: its refresh
token is kept in your login keychain (service `agent-office-companion`, account = the office's address), never in
files, logs or settings, and it never shares or rotates the app's sign-in. Tokens go only to the office's own host
over https (plain http only for an office on this computer). Sign out forgets the token and the office.

## Build and run

Needs macOS 13 or later and Swift 5.10 or later (the Command Line Tools are enough; a universal build needs Xcode).

```sh
companion/mac/scripts/build-app.sh            # build/Agent Office Companion.app, signed ad hoc
open "companion/mac/build/Agent Office Companion.app"
```

An ad hoc signature is for your own Mac: the first start after each new build asks once before reading the kept
sign-in from the keychain. A build for other people needs a Developer ID signature and notarization.

## Checks

```sh
cd companion/mac && swift run CompanionTests     # addresses, sign-in pieces, the feed, the summary, the keychain
node companion/mac/Tests/e2e.mjs                 # against a real Office Server and a test sign-in provider
```

The end-to-end test needs `pnpm install` in `server/`. It runs a debug build in its check mode (the companion's
own model without the menu, with a stand-in browser and a keychain file of its own; never your login keychain).
A debug build also draws the menu to a picture:
`.build/debug/AgentOfficeCompanion --check --snapshot menu.png --feed ../../spec/v0/examples/feed.sample.json`.

## Layout

| folder | what |
|---|---|
| `Sources/CompanionCore/` | office addresses, discovery, sign-in pieces, the loopback address, the keychain, the feed, the summary |
| `Sources/AgentOfficeCompanion/` | the menu bar app (SwiftUI `MenuBarExtra`), its model, notifications, the check mode |
| `Tests/CompanionTests/` | the checks (a plain program: `swift test` needs Xcode for its test libraries) |
| `Tests/e2e.mjs` | the end-to-end test |
| `scripts/build-app.sh` | builds and signs the app bundle |

Licence: Apache-2.0 (`LICENSE`).
