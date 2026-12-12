# Agent Office client

The app: a Godot 4.7.2 project for computers (macOS, Windows), phones (iOS, Android) and desktop browsers (the web
build). It shows an office from an Office Server (`server/`), or the demo office without one.

## Run it

Open this folder in Godot 4.7.2 and press Play, or start it from a shell (app options go after `--`):

    godot --path client                                    # the connect screen
    godot --path client -- --demo                          # the demo office, no server
    godot --path client -- --server=https://office.example.com
    godot --path client -- --feed=spec/v0/examples/feed.sample.json   # a feed file (from the repository's top folder)

`app/main.gd` lists every option. `--phone` shows the phone layout on a computer.

## Invite links

An office's invite page (`https://<office>/join`) opens the app with `agentoffice://connect?office=<the office's
address, URL-encoded>`. The app asks first, because a link can come from anyone: its card reads the office's public
discovery document (no sign-in; `app/net/office_peek.gd`) and shows "You are invited to" with the office's name, its
address and how people sign in there ("Sign in with GitHub" for an office that signs people in with GitHub, and
the address the browser opens; only github.com is called GitHub). Nothing connects until the person says so; a link found on the clipboard asks the office
nothing until the person chooses "Use this invite link", and no card is swapped while it is open. The office's
name is its own text: it is the card's title, and the app's sentences name the office by its address. When the
app cannot open the office (offline, not an Agent Office, no valid certificate, an app too old for it), the card
says why in plain words, with Try again or Get the new version. Plain http stays for an office on this computer;
an address with a hidden character (Unicode's format characters and line separators) is refused.
While the browser sign-in waits, the screen names the page's address and can open the page again; the browser's
last page names the office's address and says to go back to the app, and on a computer the app comes to the front.

- **macOS**: the app claims the scheme in its `Info.plist` (`export_presets.cfg`). A link opens the app, or comes to
  the app that runs (macOS starts a second copy, which hands the link over and quits: `app/net/instance_link.gd`).
- **Windows**: the app registers the scheme for the person who runs it, at its first start
  (`HKCU\Software\Classes\agentoffice`; `app/net/link_scheme.gd`), and the same hand-over applies. The installer
  (Releases, below) registers it when it installs, so a link works before the first start.
- **Android**: the app's Android plugin (`native/android`, added to the Gradle build by
  `addons/agent_office_android`) claims the scheme with an intent filter on Godot's activity. A link opens the app,
  or comes to the app that runs. The sign-in comes back the same way, to `<package name>:/oauth/callback`. Hosted
  worlds' `/join` pages are App Links too, but Android opens the app for them only once it has verified the host
  (its `/.well-known/assetlinks.json` names the app's signing key): until then they open in the browser, whose
  `/join` page links the app with `agentoffice:`. The internal school app (`Android school`) claims neither, only
  its own sign-in's return: on a phone with both apps, invite links open the public app without asking which.
- **iOS**: no scheme yet (it needs native code). The connect screen's "Paste invite link" reads the clipboard when
  it is tapped.
- **Everywhere**: the address box takes a pasted invite link (either form), and on a computer the app offers an
  invite link it finds on the clipboard when it comes to the front ("Invite link on your clipboard").

To try one without a browser: `godot --path client -- "--uri=agentoffice://connect?office=https%3A%2F%2Foffice.example.com"`
(a start with a link follows no other app option).

## The office board

An office's board (`docs/board.md`) is the Board panel (`app/board/`): the Board button at the bottom, with how
many threads wait on you, the key O, or the menu's row. It lists the threads of Waiting on me, Mentions me, Open and
All, a page at a time; opens a thread with its replies; and starts one (Ask: the thread waits on the people picked;
@name only points someone to it). In a thread: reply, Approve (only on a thread that asks you), Resolve and Reopen.
A draft stays until the office takes it, also when the panel closes or a write fails.

- **Safe text**: posts are the board's Markdown, drawn as BBCode by `app/board/board_markdown.gd`. Every bracket of
  a post is shown as text, so a post can add no tag (`[url]`, `[img]`, fonts, colours); links go only to http and
  https addresses with a host, and open through `WebLink`. A link's address is percent-encoded (all but letters,
  digits and `-._~:/?#@!$&()*+,;=%`), so a quote in it cannot hide the words after it; emphasis that crosses
  (`**a _b** c_`) is dropped in its line. Fields of the board's answers that break its schema (null, a number, a
  list where text is due) draw what they can. Long posts are cut (all of one on request) and a long thread shows
  its newest replies first ("Show earlier" adds the earlier ones above); the posts' text is drawn a few a frame,
  each label laid out once at its own width. The asks' text in the wait sheet and the news use the app's older
  converter (`app/ui/markdown.gd`), which encodes its link addresses the same way.
- **Up to date**: the panel loads when it opens and after each write, again on the office's board events (the
  live socket, or the feed's polling) and every 30 s while it is open; a reload reads all the pages shown again.
  The Board button's count comes from the board's own Waiting on me.
- **Where it works**: the app takes the board's address from the office's discovery (`endpoints.board`) and only
  on the office's own host. An office without a board (`office.features.board: false`, the demo office) shows no
  Board button. In a browser the board answers the web build only when the office serves the page itself (the
  board refuses pages of other sites), and signing in from a browser is not built yet.
- `--panel=board`, `--panel=board:<filter>`, `--panel=board:new` or `--panel=board:<thread id>` opens it at start.

## Tests

Import the project once, then run every test (headless, each alone with a time limit):

    godot --headless --path client --import
    GODOT=/path/to/godot client/tests/run.sh               # every tests/test_*.gd
    GODOT=/path/to/godot client/tests/run.sh test_about    # some of them

A test passes only when it reaches its end: Godot ends with status 0, the log has no script error (`SCRIPT ERROR`;
a parse error is one too), and the test prints its own final line, `test_<name>: N checks, M failed`, with no failed
check. A script error stops only the function it happens in, so a test can stop part way and still end with status
0 and its final line; the runner fails it. `tests/runner/check.sh` checks the runner itself with stand-in tests: one
that passes, and ones that stop early, that do not parse, that have no final line, that count a failed check and
that never end (CI runs it before the tests).

A test keeps the app's settings in memory (`AppSettings.is_test()`: its scene or script is in `res://tests/`), so a
test run never reads or changes your own `user://settings.cfg`.

The end-to-end tests (`tests/e2e_*.mjs`) start the app against a real Office Server and a test sign-in provider
(`e2e_board.mjs`: the app's board panel posts, replies, resolves and approves while another person uses the web
API; `e2e_soccer.mjs`: in a soccer club, the app watches a match the server plays, live and again). They need Node 24
and `pnpm install` in `server/` first.

Some checks need a phone: `tests/run_android.sh` exports the "Android tests" preset (the app with its tests, as a
separate app, `dev.agentontheboard.client.tests`), installs it on the emulator or phone that adb sees and runs
`tests/on_device.tscn` there, as a first start (no data and no shader cache): the kept sign-in in the Android
Keystore, the app's Android plugin with Health Connect, and the sport worlds on the phones' renderer (Mobile, on
Vulkan; `tests/world_checks.gd`): the soccer club in three views by day and one in the evening, then a match watched
again in the match view, paused on the wide camera, on the scorer up close and on the goal's replay from both angles;
then the padel club, its overview and its live match in the match view (a rally, with the ball in play), by day and
in the evening. Any shader or script error fails the run. Each view's picture goes to `build/test-logs/on-device/`
(`<view>.png` as the app drew it, `<view>-screen.png` as the device showed it), and its frame rate is printed, for
information only: an emulator draws in software. The checks open Health Connect's own permission screen and the
script taps Allow on it with UI Automator (through adb, so an emulator with no window works too); `HEALTH=granted`
allows the app beforehand instead, and then no screen opens. Godot's Android export settings must be set, as for an
Android build:

    GODOT=/path/to/godot ADB=/path/to/adb [WANT_RENDERER=mobile] client/tests/run_android.sh

`APK=<path>` installs a tests build made before instead, and `--no-worlds` in the launch arguments leaves the worlds
out (the iOS Simulator in CI draws in software with the Compatibility renderer, so it runs the rest only). A run
whose app writes no log line for 10 minutes (`TEST_QUIET_S`: a frozen app) fails then, with the app's threads in
`build/test-logs/on-device/threads.txt` (a check that waits prints a line every minute while it waits). In CI
(`FREEZE_RETRY=1`), an app that froze in a world (Godot's loading deadlock, decision 98) gets one more start from
that world instead, after a warning that names the world and a line in the job summary; a second freeze fails the
run (`threads-2.txt`). `WARM_START=soccer` (or `padel`), after a run on the same device, starts that world once more
with the run's data (no install, no data cleared): its load and first view, which must start warm, with no warm-up
and its loads spread over the worker pool; its log and pictures go to `on_device-warm.log` and `on-device-warm/`.
`WORLDS=soccer` (or `padel`) checks that world alone, and a second start after a freeze checks it alone too: CI
checks each world on its own emulator, after a build job that passes the tests build on, and starts the padel club a
second time after its checks. At its end the script lists the times the checks measured (a club's load, the soccer
match's warm-up, the whole run), each with its soft line and its limit: a time past its soft line still passes, but
gets a GitHub warning, and in CI every time goes into the job summary on every run, so a run twice as slow shows while
the checks stay green (the soft lines: `SOFT_S` in `tests/world_checks.gd`, and `TEST_SOFT_S` for the whole run).
`tests/test_run_android.sh` checks all this with a stand-in for adb, without a device.
A run where adb cannot reach the device or install or start the app ends with status 3 (CI tries it once more on a
new emulator). The tests build turns off two things the app uses: Android's frame pacing, because with it the
emulator's Vulkan never shows a frame (its present returns `VK_INCOMPLETE`, and the app stops), and the full screen
(immersive) mode, which stopped it the same way on a Mac's emulator. A real phone shows the app with both.

## Builds

The presets are in `export_presets.cfg`. Godot's shader baker puts the compiled shaders into a build, so its first
start does not compile them. The baker needs the editor running the renderer the build uses, on a GPU that can run
it.

| build | preset | baked on | shaders |
|---|---|---|---|
| macOS | `macOS` | a Mac with Xcode (for the Metal toolchain) | baked |
| Windows | `Windows Desktop` | the same Mac | Vulkan baked; Direct3D 12 shaders compile at the first start (only Windows can bake them) |
| Android | `Android` | a Mac with Apple silicon (or another computer whose GPU runs the Mobile renderer) | baked |
| iOS | `iOS` | a Mac with Xcode and Apple silicon (not a virtual machine) | baked |

These and `Web` are the public builds: until the school is public, they leave out its two packs and its demo, and
none has the `school` feature that opens it. The internal and test presets (`macOS private bench`, `Android tests`,
`iOS tests`, and `Android school`, the app for the owner's own Android phones) keep the school and have the feature;
`pack desktop` and `pack mobile` build one content pack each (`docs/worlds.md`, "The kids' gate").

Every build of the app carries Godot's text data (`icudt_godot.dat`, 4.8 MB, 2.8 MB with gzip), which the export
takes from the installed export templates (`project.godot`, `internationalization/locale/include_text_server_data`).
The templates have none of their own (the editor has it built in): without it every code point counts as a letter,
so a cut can take an emoji's skin tone or a keycap's mark away, and Thai wraps inside words. A content pack's export
leaves it out (the app has it). `tests/test_emoji.gd` checks the setting, and `web.mjs` fails a web build without
the file.

CI (`.github/workflows/client-builds.yml`) builds the macOS and Windows apps with baked shaders. The phone builds in
CI (`phone-builds.yml`) are checks and test builds without baked shaders, so they compile their shaders on the phone
at the first start: GitHub's runners have no GPU that runs the Mobile renderer. The android job builds the app and
its tests build (and the internal school app, to check it, never uploaded); then two android on-device jobs run the
on-device checks at once, each on its own Android emulator (the soccer club on one; the padel club and its warm
second start on the other), whose software GPU (SwiftShader) runs the Mobile renderer on Vulkan: the renderer
compiles every shader the worlds use and draws them there, slowly (about an hour of two runners). So the android and
ios jobs run on every pull request that changes the client or the packs, and the on-device jobs only when one of
these holds:

- the pull request changes a file on the core list (the workflow's changes job: the loads and the warm-up of the
  render pipelines, the characters, the shaders, the engine's and the export's settings, the graphics levels, the
  app's plugins, the worlds' scenes, packs and content, what a club makes in code as it starts, the padel game and
  the soccer match view, the evening's lights, and the on-device checks themselves);
- it has the `on-device` label: add it to run them on any pull request (adding it starts a run);
- a merge to office-native changed the client or the packs: each merge runs them. At most one run waits behind the
  one that runs, and a newer merge replaces it; the newer run checks the replaced merge's change too (its tree holds
  it), but builds iOS only for its own change.

The changes job's summary says whether they run on a run, and why. They cannot be started by hand: GitHub offers
Run workflow only for a workflow on the default branch (main), which has no workflows; the label does it.

### An Android build with baked shaders

Set the Android SDK (platform 36, build-tools 36.1.0) and a Java 17 in Godot's editor settings (Export > Android),
and your release key in the preset or in `GODOT_ANDROID_KEYSTORE_RELEASE_PATH`, `_USER` and `_PASSWORD`. The
Android presets use Godot's Gradle build, with the app's Android plugin: build the plugin first (it runs its unit
tests too), then export with Godot's build template installed:

    client/native/android/build.sh
    godot --path client --rendering-method mobile --rendering-driver vulkan --install-android-build-template --export-release Android build/android/agent-office.apk

The export plugin (`addons/agent_office_android`) adds the plugin, its pinned libraries and the app's links to the
build, and raises the template's Android Gradle plugin to 8.9.1, which Health Connect's client needs.

### An iOS build for iPhones

On a Mac with Xcode and Apple silicon (not a virtual machine), with your own App Store team:

1. In Godot, Project > Export > iOS: set the App Store team id (`application/app_store_team_id`) and the bundle id.
2. Export the Xcode project with the Mobile renderer running in the editor, so the baker includes its own shaders:

       godot --path client --rendering-method mobile --export-release iOS "build/ios/Agent Office.ipa"

3. Open `build/ios/Agent Office.xcodeproj` in Xcode, sign it, and run it on an iPhone or archive it.

The minimum is iOS 17 (Metal 3.1): Godot 4.7.2 crashes at start when the baker has to skip shaders for an older
level.

## Releases (Mac and Windows)

A version tag (`vX.Y.Z`, or `vX.Y.Z-<label>` for a pre-release) runs `.github/workflows/release-apps.yml`, but only
where the repository variable `PUBLISH_APPS` is `true`. It takes the version from the tag
(`tools/release_version.mjs`), exports both apps on a Mac, makes the Mac disk image (`tools/package_mac.sh`) and the
Windows installer (`tools/windows/agent-office.iss`, tried by `tools/windows/check_installer.ps1`), and attaches
them to the tag's GitHub release:

| file | what |
|---|---|
| `agent-office-macos.dmg` | the Mac app, with a link to Applications to drag it onto |
| `agent-office-windows-setup.exe` | the Windows installer: for this person, no administrator; registers invite links |
| `agent-office-windows.zip` | the Windows app without an installer |
| `SHA256SUMS.txt` | the files' SHA-256 sums |

The names never change, so `https://github.com/<owner>/<repository>/releases/latest/download/<file>` always gives
the newest release's file. [docs/install-apps.md](../docs/install-apps.md) lists the addresses and the words people
see the first time they open an app. CI (`client-builds.yml`) makes the disk image and the installer on every
change and tries them; it signs a copy of the Mac app with a test certificate, so the signing path is checked too.

**Signing the Mac app.** Five repository secrets (Settings, Secrets and variables, Actions):

| secret | what |
|---|---|
| `MACOS_CERTIFICATE_P12_BASE64` | the "Developer ID Application" certificate with its private key, exported from Keychain Access as a .p12 file, in base64 (`base64 -i cert.p12`) |
| `MACOS_CERTIFICATE_PASSWORD` | that .p12 file's password |
| `APPLE_API_KEY_P8_BASE64` | an App Store Connect API key for notarization (a team key, role Developer), its .p8 file in base64 |
| `APPLE_API_KEY_ID` | that key's id |
| `APPLE_API_ISSUER_ID` | the issuer id shown above the team keys |

With all five, the app and its disk image are signed with the hardened runtime, notarized and stapled. With none,
they are not signed, and macOS asks people to allow the app once (docs/install-apps.md). With only some, the
workflow stops. The Windows app is not signed yet.

A disk image on a Mac: export the macOS app (Builds, above), then `client/tools/package_mac.sh`. It writes
`build/macos/agent-office-macos.dmg`, not signed unless the five values are set.

## The web build

The same app in a desktop browser, for now with the demo office (decision 88 in `PROGRESS.md`). One command exports
it and serves it on this computer:

    GODOT=/path/to/godot node client/tools/web.mjs       # then open http://127.0.0.1:8486/?demo=1

It exports with the `Web` preset into `client/build/web/` (git ignores it) and serves that folder on 127.0.0.1 only,
at port 8486 or the next free one. `--no-export` serves the last build, `--no-serve` only exports, `--port <n>`
starts at another port. Godot's 4.7.2 export templates must be installed (they include the web ones).

- **The page** (`web/shell.html`): a loading screen with the app's name and the download's progress, kept until the
  app shows its first screen, a short notice when the browser has no WebGL 2, and one when the app does not start
  (its files did not load, or stopped loading). "Stopped loading" means no progress for a minute while the page is
  shown (a background tab's time does not count), and it goes away if the start goes on after all. Nothing is
  loaded from elsewhere. Links open in a new tab that cannot reach back to the office's (`noopener,noreferrer`).
- **The address** takes a safe list of the app's options (`app/web/web_page.gd`): `?demo=1`, `?server=<URL>`,
  `?connect=1`, `?quality=auto|high|medium|low`, `?evening=day|evening|auto` and `?tv=1`. Nothing else: a link can
  never start a test or benchmark run, or pick whom to sign in as. `?server=` asks "Connect to <office>?" first,
  as an invite link does, and keeps nothing before a yes.
- **Any static host**: the build uses Godot's web template without threads, so it needs no cross-origin isolation
  headers (COOP/COEP). Serve `.wasm` as `application/wasm`; a host's gzip or brotli cuts `index.wasm` from 40 MB to
  8 to 10 MB (the art in `index.pck`, 109 MB, is already compressed for the GPU and shrinks less: 83 to 85 MB).
- **What differs from the computers' app**: the browser has Godot's Compatibility renderer (WebGL 2) only, so no
  SSAO, SSIL, SSR, volumetric fog or TAA; the baked light, the glow, the vignette and the evening look the same, and
  MSAA smooths the edges. Without TAA a slowly turning view makes the floor's highlights sparkle, so the camera
  holds still between moves (no idle sway). In a computer's browser Graphics Auto starts at medium, and medium and
  high draw the 3D view at the screen's own pixels (2 per point on a Retina screen), medium with MSAA 2x and high
  with 4x: Compatibility can only stretch a smaller view (no FSR), which blurred and made moving edges sparkle; low
  keeps 1 pixel per point for a slow computer. A phone's or a tablet's browser starts at low (an iPad's Safari,
  which says Mac, counts by its touchscreen), and Auto judges the frames while the page is visible and keeps its
  blocks across visits (decision 92). The first visit compiles the office's shaders in the browser (about 40 s on a
  fast Mac; the next visits open in about 7 s). The browser keeps no sign-in (it has no keychain), the app never
  quits (close the tab), F asks the browser for full screen, a new version of the office asks for a reload, and the
  connect screen does not offer an invite link from the clipboard (the browser would ask for permission to read it).
  The build has the ground floor only (the demo office's), and the phones' emoji font (a page reaches no system
  font). Signing in to an office from a browser is not built yet.
- **What it leaves out**: every world's `/play` serves this build, so the `Web` preset leaves some packs out whole
  (`packs/<id>/*` in its `exclude_filter`: the private packs, and the school's two packs until the school is public,
  `docs/worlds.md`, "The kids' gate") and some files by their exact names (the school's demo among them). After each
  export (and before it serves an old build) `web.mjs` reads `index.pck` (`tools/web_holds.mjs`) and, when it holds
  one of those files or a file of one of those packs, or their bytes under another path, removes the build and fails;
  the worlds' upload holds each build to the same check. `node --test client/tests/web_holds.test.mjs` tests the list
  and the check (CI runs it too).
- **Test**: `node --test client/tests/web_shell.test.mjs` runs the page's script with a stand-in page (the watchdog
  and its notices; no browser). `node client/tests/web_smoke.mjs` opens the build in headless Chrome (never a
  window), waits until the demo office is in and checks that the picture holds still; `--hidden 70` first loads it
  in a background tab for 70 s, `--dpr 2` is a Retina screen, and `--expect-notice` checks the no-WebGL notice. It
  also checks that the canvas has the screen's own pixels and that the app starts at medium (or at the address's
  `?quality=`) with the 3D view at the screen's own pixels. `--query 'world=soccer' --no-bptc` opens the soccer
  world with WebGL's BPTC hidden, as in a phone's browser, and checks that its lightmaps are unpacked to RGB9_E5.
  CI runs the first, exports the build on Linux, runs the smoke test these ways with Chrome's software renderer (on
  the 2x screen at `?quality=medium`), and keeps the build as the `agent-office-web` artifact.

## Folders

- `app/`: the app's scripts and scenes (`main.gd` is the entry point).
- `packs/`: the content packs built into the app (`default` is a link to `packs/default/` at the top of the repo).
- `demo/`: the demo office's feed.
- `fonts/`: the emoji font (phones and the web build; computers use the system's).
- `web/`: the web build's page (Godot's HTML shell).
- `tests/`: the tests above.
- `tools/`: build tools (`web.mjs` exports and serves the web build).
