# Agent Office client

The app: a Godot 4.7.2 project for computers (macOS, Windows), phones (iOS, Android) and desktop browsers (the web
build). It shows an office from an Office Server (`server/`), or the demo office without one.

## Run it

Open this folder in Godot 4.7.2 and press Play, or start it from a shell (app options go after `--`):

    godot --path client                                    # the connect screen
    godot --path client -- --demo                          # the demo office, no server
    godot --path client -- --worlds                        # browse and create local worlds
    godot --path client -- --world=skyline                  # Skyline Office
    godot --path client -- --world=marina                   # Marina Padel
    godot --path client -- --world=summit                   # Summit Stadium
    godot --path client -- --kickoff                       # play 4v4 at Summit
    godot --path client -- --kickoff=soccer                # play 4v4 in daylight
    godot --path client -- --server=https://office.example.com
    godot --path client -- --feed=spec/v0/examples/feed.sample.json   # a feed file (from the repository's top folder)

Choose **Explore worlds** on the connect screen to try the bundled worlds. Choose **Play now** for a quick
visit, or **Create world** to keep the name of a place and your player name on this device. **Saved** reopens
these places. **Remove** asks before it clears a local entry. The bundled office and sports games start fresh each visit. The menu in a game takes you back
to the gallery. For a shared world, use **Create online in browser** in an app that includes a hosting page.
Joining with an invite still opens the invite first. A standalone local web export also takes `?worlds=1`,
`?world=skyline`, `?world=marina` or `?world=summit`. A hosted `/play` always opens its own world.

Choose **Play 4v4** on either soccer card for [Kickoff](../docs/kickoff.md). In a connected soccer club,
choose **Play 4v4** and **Play together**. Each member plays on their own device. A native client started with
`-- --server=https://office.example.com --kickoff` goes to the team picker after sign-in as a club player.

`app/main.gd` lists every option. `--phone` shows the phone layout on a computer.

Android's Back, its button or a swipe from the screen's edge, does what Esc does on a computer: it closes what is
open, one thing each time. With nothing open the app goes to the background and comes back as it was; Back never
quits it (`app/app_back.gd`). So a new panel that closes on Esc closes on Back too. What closes on a press beside it
waits for a finger to lift (`Sheet.press_closes`): a swipe starts as a finger on the app.

## Hebrew and the classroom shop

Classroom, Butterfly Garden, Padel Club and Marina Padel have a language button at the top of the in-game menu.
Select **עברית** or **English** to keep that choice on this device. Use `--lang=he` or `--lang=en` to start in a
particular language. The web build accepts `lang=he` and `lang=en` in the query string. Names and messages from
classmates and teachers stay as written.

The private school build includes the following local previews. Open these after running
`GODOT=/path/to/godot node client/tools/web.mjs --school` or use the options after `--` in Godot.

| In the browser | On the desktop | Opens |
|---|---|---|
| `?world=school&shop=squishies&lang=he` | `--world=school --shop=squishies --lang=he` | The Hebrew Squishies tab of the demo shop |
| `?world=garden&shop=mochi&lang=he` | `--world=garden --shop=mochi --lang=he` | Try Mochi's glitter hearts in Butterfly Garden |
| `?world=school&shop=boba&lang=en` | `--world=school --shop=boba --lang=en` | Try Boba's pearl bubbles in Classroom |
| `?garden-home=1&lang=he` | `--garden-home --lang=he` | Create or continue a saved Butterfly Garden |
| `?world=marina&lang=he` | `--world=marina --lang=he` | Marina Padel in Hebrew |

The two free samples work only in a local demo. Playing with a sample leaves coins, unopened packs and
ownership unchanged. For your collection, choose **Shop → Squishies → Buy pack** to spend 5 class coins.
Tap the paid bag or **Open pack** to discover one of 24 toys. Each pack adds a toy you don't have yet.

Follow the cue on the toy. Rub Mochi back and forth, then sweep up the glitter hearts. Hold Boba, then
pop the bubbles. Pinch with two fingers to squeeze a toy. A long press can start any trick. For keyboard
play, focus the toy and press Enter to advance one step at a time. Use the corner button to enlarge the toy.

Select **Play in class** (**לשחק בכיתה**) to bring the toy to a desk. Tap the toy in a classmate's hands for
an extra squeeze. Seated classmates also take short turns on their own. They put toys away when they get busy.
In a new online class the teacher can show a toy at their own desk, even before a student joins.
Teachers only play when they choose to do so. Desk play is a local animation. It does not give anyone
a toy, change the class score or send a purchase.

A quick demo starts fresh. A named Butterfly Garden keeps the collection and any unopened pack on this device.
In a browser, return to the same site in the same browser profile with site storage enabled. Each new garden star
earns 2 coins. In a hosted classroom the server owns each member's shelf and balance. See
[the shop contract](../spec/docs/model.md#shop-collectibles-upgrades-rooms).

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

A hub (a service that hosts offices: hosted worlds) has invites of its own. Such a link is a page of the hub, not an
office: an invite is `https://<hub>/i/<code>`, and the page of an office there is `https://<hub>/w/<name>`. People join
on it in the browser, and its "Open in the app" is then an `agentoffice:` link to the office. The app knows these pages
by the form of their address (`InviteLink.hub_page`; it asks no server and names no service) and does not try to
connect. Its card says "This invite opens in your browser. Join there, then press Open in the app.", shows the whole
address, and has one button, **Open in your browser**. The page opens only when the person presses that button, at
exactly the address that the card shows: https (plain http for a hub on this computer), no user name in front of the
host, no letters that hide or turn text, no query, at most 120 characters, and a port is shown. The `agentoffice:` link
that comes back from the page answers the question, also when the person went there without the button: the hub's card
goes, and a second later the office's asks. In TV mode the card has no button and says to open the address on another
device. An office of your own can live under a path, but not at exactly `/i/<x>` or `/w/<x>`: there, only its `/join`
link opens it.

The address box also takes the address of one of the office's own pages (`/join`, `/play`, `/board`, `/admin`) for the
office (`InviteLink.typed`): only the end of the path goes, so the app asks the same server, and the box shows the
office's address. An address like that on the clipboard is no invite and is not offered (many sites have an `/admin`),
but for `/join`. An address that is no office's gets a sentence that helps: "If someone sent you an invite link, open it
in your browser first." What a copy takes along around a link or an address does not count: spaces, quotes, the
invisible direction marks of a right-to-left chat, and one closing sign of its sentence.

- **macOS**: the app claims the scheme in its `Info.plist` (`export_presets.cfg`). A link opens the app, or comes to
  the app that runs (macOS starts a second copy, which hands the link over and quits: `app/net/instance_link.gd`).
- **Windows**: the app registers the scheme for the person who runs it, at its first start
  (`HKCU\Software\Classes\agentoffice`; `app/net/link_scheme.gd`), and the same hand-over applies. The installer
  (Releases, below) registers it when it installs, so a link works before the first start.
- **Android**: the app's Android plugin (`native/android`, added to the Gradle build by
  `addons/agent_office_android`) claims the scheme with an intent filter on Godot's activity. A link opens the app,
  or comes to the app that runs. The sign-in comes back the same way, to `<package name>:/oauth/callback`; when Android
  has ended the app behind the browser meanwhile, the app that starts goes on with it (`app/net/sign_in_note.gd`). Hosted
  worlds' `/join` pages are App Links too, but Android opens the app for them only once it has verified the host
  (its `/.well-known/assetlinks.json` names the app's signing key): until then they open in the browser, whose
  `/join` page links the app with `agentoffice:`. The owner's school app (`Android school`) claims the same links and
  its own sign-in's return: on a phone with both apps, Android asks which one opens an invite link.
- **iOS**: no scheme yet (it needs native code).
- **Phones**: the connect screen's "Paste invite link" reads the clipboard when it is tapped. It also finds the link in
  a whole chat message, which is what Copy takes on a phone; with two different ones in it, it asks for one of them
  (`InviteLink.inside`).
- **Everywhere**: the address box takes a pasted invite link (any of these forms), and on a computer the app offers an
  invite link it finds on the clipboard, with nothing else there, a moment after it comes to the front ("Invite link on
  your clipboard"). When a clicked link brought it there, that link asks instead, and what the clipboard held then is
  not offered later. The card takes no press for its first half second, because it comes by itself.

**The first start.** Who has just installed the app often opens it from its folder, or from the phone's installer, and
not with a link: the app knows no office yet. So with no recent office the connect screen says the way on above
everything else: "Got an invite? Go back to its page in your browser, and press Open in the app." The demo office stands
below, as a quiet link for people with no invite. A service that hosts offices has a page where its people find theirs:
an export with that page's https:// address in the environment variable `AO_WORLDS_PAGE` makes an app whose first screen
has a button for it, "My worlds", with its address (`res://worlds_page.txt`, written by
`addons/office_tools/pack_export.gd`; CI takes the address from the repository's variable of the same name). Any other
app has only the words.

To try a link without a browser: `godot --path client -- "--uri=agentoffice://connect?office=https%3A%2F%2Foffice.example.com"`
(a start with a link follows no other app option).

## Gallery pictures

The pictures in `app/worlds/gallery/` show the bundled packs in Godot. The wide shots and the player close-ups
are 1600 pixels across. Credit the screenshots and the art to Agent Office contributors under CC BY 4.0.
For the source art and licences see `packs/default`, `packs/soccer`, `packs/padel` and `packs/athletes`.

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

## Report a problem

"Report a problem" is a row of the menu and a link at the bottom of the connect screen, for a person who cannot get
in. Its sheet (`app/panels/report_panel.gd`) shows a short text: what the person writes, the facts (the build, the
device, the renderer, the world's host, the connection, the time) and the end of the app's own log. "Copy" puts it on
the clipboard. The app sends nothing and stores nothing: the log and the words that are not copied yet are kept in
memory, and end with the app.

- **Nothing private is in it.** One function decides, `ReportLog.rule` (`app/report/report_log.gd`), and it is a list
  of what may show: a line stays only when it has a form of the list `FORMS`, and a value in it shows only in a slot for
  a number, a known word or a file of the app. Any other value is "…", and any other line is left out. An engine error
  shows its place in the source only. So a token, a code, an address, a name or somebody's text has no way in, also
  when a new line of code prints one. `tests/test_report.gd` feeds it lines of each kind.
- **A new line of the log** shows in a report only when its form is added to `FORMS`. When a sentence changes in the
  code and not in `FORMS`, `tests/test_report.gd` fails and names it.
- **The build's commit**: each export writes `res://build_commit.txt` (`addons/office_tools/pack_export.gd`).
- A release build has no log lines for script errors: Godot writes them in debug builds only.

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
test run never reads or changes your own `user://settings.cfg`. `tests/run.sh` also runs each test with a home folder
of its own (a new empty one, gone after the test), so the test's other `user://` files are never the app's on this
computer either: the recent offices (the app opens the last one at start), a sign-in that waits, logs. Run tests
through it.

The end-to-end tests (`tests/e2e_*.mjs`) start the app against a real Office Server and a test sign-in provider
(`e2e_board.mjs`: the app's board panel posts, replies, resolves and approves while another person uses the web
API; `e2e_soccer.mjs`: in a soccer club, the app watches a match the server plays, live and again). They need Node 24
and `pnpm install` in `server/` first. The following runs also check that the new layout reached each client.

    node client/tests/e2e_board.mjs --skyline
    node client/tests/e2e_padel.mjs --marina
    node client/tests/e2e_soccer.mjs --summit

To test the menu in a real window, run the following with a temporary home directory. It sends pointer events,
creates and reopens a local office, then visits both sports clubs and returns through each menu.

    godot --path client res://tests/test_world_gallery.tscn -- --gallery-tour


`tests/first_start.mjs` opens the finished app as on a computer that never had it, and it draws (so it opens windows:
CI's Mac job runs it). A start must load one thing at a time, or it can stand still for good (decision 98): the script
tells such a start from a slow one, and keeps its threads:

    node client/tests/first_start.mjs --app="client/build/macos/Agent Office.app" --worlds=soccer,padel

Some checks need a phone: `tests/run_android.sh` exports the "Android tests" preset (the app with its tests, as a
separate app, `dev.agentontheboard.client.tests`), installs it on the emulator or phone that adb sees and runs
`tests/on_device.tscn` there, as a first start (no data and no shader cache): the kept sign-in in the Android
Keystore, the app's Android plugin with Health Connect, and the worlds on the phones' renderer (Mobile, on Vulkan;
`tests/world_checks.gd`): the soccer club in three views by day and one in the evening, then a match watched again in
the match view, paused on the wide camera, on the scorer up close and on the goal's replay from both angles; then the
padel club, its overview and its live match in the match view (a rally, with the ball in play), by day and in the
evening; then the school's classroom; then the office with a whole team in it (every character and pet of the default
pack), both by day and in the evening. There the script also presses Android's Back, which closes the open menu; a
second press puts the app in the background, and the script brings it back to the same office. Any shader or script
error fails the run. Each view's picture goes to
`build/test-logs/on-device/` (`<view>.png` as the app drew it, `<view>-screen.png` as the device showed it), and its
frame rate is printed, for information only: an emulator draws in software. A first start must load one scene at a time
(decision 98): the checks count the loads, and the log has a line as each one starts and ends (`on-device: load: ...`).
The checks open Health Connect's own permission screen and the script taps Allow on it with UI Automator (through adb,
so an emulator with no window works too); `HEALTH=granted` allows the app beforehand instead, and then no screen opens.
Godot's Android export settings must be set, as for an Android build:

    GODOT=/path/to/godot ADB=/path/to/adb [WANT_RENDERER=mobile] client/tests/run_android.sh

`APK=<path>` installs a tests build made before instead, and `--no-worlds` in the launch arguments leaves the worlds
out (the iOS Simulator in CI draws in software with the Compatibility renderer, so it runs the rest only). A run
whose app writes no log line for 10 minutes (`TEST_QUIET_S`: a frozen app) fails then, with the app's threads in
`build/test-logs/on-device/threads.txt` (a check that waits prints a line every minute while it waits); in CI the job
summary also says in which world it froze, and when. `WARM_START=soccer` (or `padel`), after a run on the same device,
starts that world once more with the run's data (no install, no data cleared): its load and first view, which must start
warm, with no warm-up and its loads spread over the worker pool; its log and pictures go to `on_device-warm.log` and
`on-device-warm/`. `WORLDS=soccer` (or `padel`, `school`, `office`) checks that world alone: CI checks each world on its
own emulator, after a build job that passes the tests build on, and starts the padel club a second time after its
checks. At its end the script lists the times the checks measured (a world's load, the soccer match's warm-up, the whole
run), each with its soft line and its limit: a time past its soft line still passes, but gets a GitHub warning, and in
CI every time goes into the job summary on every run, so a run twice as slow shows while the checks stay green (the
soft lines: `SOFT_S` in `tests/world_checks.gd`, and `TEST_SOFT_S` for the whole run). After its result the app quits
through Godot's own end, as a person's quit does, and the script waits for that end: a crash there fails the run too,
with the device's crash log in `build/test-logs/on-device/crash.txt` (and a line in CI's job summary), and an app that
has not ended a minute after its result (`TEST_END_S`) gets a warning and its threads.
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
`iOS tests`) and the owner's own builds (`macOS school`, `Android school` and `Web school`: the public builds with the
school, each with its own name and id beside the public app) keep the school and have the feature; `pack desktop` and
`pack mobile` build one content pack each (`docs/worlds.md`, "The kids' gate").

Every build of the app carries Godot's text data (`icudt_godot.dat`, 4.8 MB, 2.8 MB with gzip), which the export
takes from the installed export templates (`project.godot`, `internationalization/locale/include_text_server_data`).
The templates have none of their own (the editor has it built in): without it every code point counts as a letter,
so a cut can take an emoji's skin tone or a keycap's mark away, and Thai wraps inside words. A content pack's export
leaves it out (the app has it). `tests/test_emoji.gd` checks the setting, and `web.mjs` fails a web build without
the file.

CI (`.github/workflows/client-builds.yml`) builds the macOS and Windows apps with baked shaders. The phone builds in
CI (`phone-builds.yml`) are checks and test builds without baked shaders, so they compile their shaders on the phone
at the first start: GitHub's runners have no GPU that runs the Mobile renderer. The android job builds the app and
its tests build (and the internal school app, to check it, never uploaded); then four android on-device jobs run the
on-device checks at once, each on its own Android emulator (the soccer club on one; the padel club and its warm
second start on another; the school's classroom on the third; the office on the fourth), whose software GPU
(SwiftShader) runs the Mobile renderer on Vulkan: the renderer compiles every shader the worlds use and draws them
there, slowly (about two hours of runners in all, the longest job most of an hour). So the android and ios jobs run on
every pull request that changes the client or the packs, and the on-device jobs only when one of these holds:

- the pull request changes a file on the core list (the workflow's changes job: the loads and the warm-up of the
  render pipelines, the characters, the shaders, the engine's and the export's settings, the graphics levels, the
  app's plugins, the worlds' scenes, packs and content, what a club makes in code as it starts, the padel game and
  the soccer match view, the evening's lights, what people own in the office, and the on-device checks themselves);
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

For this export only, give the editor a phone's values for two render settings: two lines under `[rendering]` in
`project.godot`, to take out again after it.

    reflections/sky_reflections/texture_array_reflections=false
    shading/overrides/force_lambert_over_burley=true

Every material's shader depends on them. The baker takes them from the computer it runs on, while a phone has its own
(`.mobile`) values: without the lines the baked shaders fit no phone, which compiles them all at its first start. The
app itself stays the same, as a phone reads its own values in any case. A release build that bakes with other render
settings than the app's gets an error that names them, and the export ends with status 1
(`addons/office_tools/baked_shaders.gd`).

The export plugin (`addons/agent_office_android`) adds the plugin, its pinned libraries and the app's links to the
build, and raises the template's Android Gradle plugin to 8.9.1, which Health Connect's client needs. At each start the
plugin also mends the engine's file of finished render pipelines, which Godot 4.7.2 sometimes writes too long and then
throws away (`PipelineCache.kt`; Godot 4.9 has the fix).

### An iOS build for iPhones

On a Mac with Xcode and Apple silicon (not a virtual machine), with your own App Store team:

1. In Godot, Project > Export > iOS: set the App Store team id (`application/app_store_team_id`) and the bundle id.
2. Export the Xcode project with the Mobile renderer running in the editor, so the baker includes its own shaders, and
   with a phone's values for the same two render settings as for Android, above:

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
starts at another port. Godot's 4.7.2 export templates must be installed (they include the web ones). `--school`
does the same with the owner's `Web school` preset, into `client/build/web-school/` (open `?world=school` for the
classroom's demo): a build that only this computer serves, never uploaded (`docs/worlds.md`, "The kids' gate").

- **The page** (`web/shell.html`): a loading screen with the app's name and the download's progress, kept until the
  app shows its first screen, a short notice when the browser has no WebGL 2, and one when the app does not start
  (its files did not load, or stopped loading). "Stopped loading" means no progress for a minute while the page is
  shown (a background tab's time does not count), and it goes away if the start goes on after all. Making a world can
  hold the page still for half a minute on a first visit, so the app first tells the page which one comes
  (`WebPage.opening`): until the world's first frame is drawn the loading screen says its name and "Getting the club
  ready. The first time can take a minute." (or the office, or the classroom), and its bar moves. It goes after two
  minutes even when the app never says that a world is there; the time in the background does not count here either,
  as a hidden page draws no frame and the app stands still. While the app asks its office, the page says after 15
  seconds that the connection may be slow. Nothing is loaded from elsewhere. Links open in a new tab that cannot
  reach back to the office's (`noopener,noreferrer`).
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
  The build has the ground floor only (the demo office's), and, as a page reaches no system font, the phones' emoji
  font beside the app's signs, and letters for names in Arabic, Devanagari and Thai (Godot's own font has Latin, Greek,
  Cyrillic and Hebrew). A name in Chinese, Japanese or Korean still shows as boxes there: their fonts are large
  (`fonts/names/README.md`). Signing in to an office from a browser is not built yet.
- **What it leaves out**: every world's `/play` serves this build, so the `Web` preset leaves some packs out whole
  (`packs/<id>/*` in its `exclude_filter`: the private packs, and the school's two packs until the school is public,
  `docs/worlds.md`, "The kids' gate") and some files by their exact names (the school's demo among them). After each
  export (and before it serves an old build) `web.mjs` reads `index.pck` (`tools/web_holds.mjs`) and, when it holds
  one of those files or a file of one of those packs, or their bytes under another path, removes the build and fails;
  the worlds' upload holds each build to the same check. `node --test client/tests/web_holds.test.mjs` tests the list
  and the check (CI runs it too).
- **The loader**: Godot's `index.js` holds `index.pck` (about 190 MB) two to three times while the page loads it: the
  download's pieces, the whole file made of them, and the copy in the engine's file system. A phone's browser closes a
  page that holds too much. So after each export `web.mjs` changes two places in `index.js`, and the page holds the
  pack once (`tools/web_loader.mjs`): in WebKit its highest went from about 1260 MB to 730 MB. A third place is the
  sound: each piece that the engine posts to its audio worklet (about 130 a second) took the whole 16 KB buffer it is
  in along, which the browser frees only later, and now takes only its own samples. An export whose `index.js` has not
  exactly these places (another version of Godot) fails, and the build is removed.
  `node --test client/tests/web_loader.test.mjs` tests it (CI runs it too).
- **What draws in every frame**: in this Godot a StyleBoxFlat, a circle, an arc, a polygon or a set of triangles gets
  new GL objects (a vertex array and its buffers) each time its control draws again, and a browser frees them only when
  its garbage collector runs. In a soccer match the HUD and the players' tags drew again in every frame: about 900
  vertex arrays and 1,700 buffers a second, and WebKit kept about 70 MB a minute of them. So a control that draws in
  every frame takes its shapes from `app/ui/round_shapes.gd` (boxes with round corners, their borders and soft shadows,
  dots and rings, from small textures made once), from meshes made once (`draw_mesh`) or from single triangles
  (`draw_primitive`), which get no new GL objects; `client/tests/test_round_shapes.gd` tests the textures. The match's
  captions and padel's marks over the office and the padel club (the champion's tag, a challenge, the TV line) draw
  so too.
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
- `fonts/`: the text signs that the app draws (`signs/`, every build: few systems' fonts have them all, and a page has
  none of them), the letters for names in Arabic, Devanagari and Thai (`names/`, the web build) and the emoji font
  (`emoji/`, phones and the web build; computers use the system's).
  `tests/test_signs.gd` reads every string of the app and its server, and fails for a character that a build would show
  as a box; `fonts/signs/README.md` says how to add one.
- `web/`: the web build's page (Godot's HTML shell).
- `tests/`: the tests above.
- `tools/`: build tools (`web.mjs` exports and serves the web build).
