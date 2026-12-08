# Agent Office client

The app: a Godot 4.7.2 project for computers (macOS, Windows), phones (iOS, Android) and browsers (WebGL2). It shows an office from an
Office Server (`server/`), or the demo office without one.

## Run it

Open this folder in Godot 4.7.2 and press Play, or start it from a shell (app options go after `--`):

    godot --path client                                    # the connect screen
    godot --path client -- --demo                          # the demo office, no server
    godot --path client -- --server=https://office.example.com
    godot --path client -- --feed=spec/v0/examples/feed.sample.json   # a feed file (from the repository's top folder)

`app/main.gd` lists every option. `--phone` shows the phone layout on a computer.

## Tests

Import the project once, then run every test (headless, each alone with a time limit):

    godot --headless --path client --import
    GODOT=/path/to/godot client/tests/run.sh               # every tests/test_*.gd
    GODOT=/path/to/godot client/tests/run.sh test_about    # some of them

The end-to-end tests (`tests/e2e_*.mjs`) start the app against a real Office Server and a test sign-in provider.
They need Node 24 and `pnpm install` in `server/` first.

Some checks need a phone: `tests/run_android.sh` exports the "Android tests" preset (the app with its tests, as a
separate app, `dev.agentontheboard.client.tests`), installs it on the emulator or phone that adb sees and runs
`tests/on_device.tscn` there (for now the kept sign-in in the Android Keystore). Godot's Android export settings
must be set, as for an Android build:

    GODOT=/path/to/godot ADB=/path/to/adb client/tests/run_android.sh

## Builds

The presets are in `export_presets.cfg`. Godot's shader baker puts the compiled shaders into a build, so its first
start does not compile them. The baker needs the editor running the renderer the build uses, on a GPU that can run
it.

| build | preset | baked on | shaders |
|---|---|---|---|
| macOS | `macOS` | a Mac with Xcode (for the Metal toolchain) | baked |
| Windows | `Windows Desktop` | the same Mac | Vulkan baked; Direct3D 12 shaders compile at the first start (only Windows can bake them) |
| Web | `Web` | any machine with Godot 4.7.2 Web templates | WebGL2 (`gl_compatibility`), single-threaded (no COOP/COEP required) |
| Android | `Android` | a Mac with Apple silicon (or another computer whose GPU runs the Mobile renderer) | baked |
| iOS | `iOS` | a Mac with Xcode and Apple silicon (not a virtual machine) | baked |

CI (`.github/workflows/client-builds.yml`) builds the macOS, Windows and Web exports. The phone builds in
CI (`phone-builds.yml`) are checks and test builds without baked shaders, so they compile their shaders on the
phone at the first start: GitHub's runners have no GPU that runs the Mobile renderer.

### An Android build with baked shaders

Set the Android SDK and a Java 17 in Godot's editor settings (Export > Android), and your release key in the
preset or in `GODOT_ANDROID_KEYSTORE_RELEASE_PATH`, `_USER` and `_PASSWORD`. Then:

    godot --path client --rendering-method mobile --rendering-driver vulkan --export-release Android build/android/agent-office.apk

### An iOS build for iPhones

On a Mac with Xcode and Apple silicon (not a virtual machine), with your own App Store team:

1. In Godot, Project > Export > iOS: set the App Store team id (`application/app_store_team_id`) and the bundle id.
2. Export the Xcode project with the Mobile renderer running in the editor, so the baker includes its own shaders:

       godot --path client --rendering-method mobile --export-release iOS "build/ios/Agent Office.ipa"

3. Open `build/ios/Agent Office.xcodeproj` in Xcode, sign it, and run it on an iPhone or archive it.

The minimum is iOS 17 (Metal 3.1): Godot 4.7.2 crashes at start when the baker has to skip shaders for an older
level.

### A Web build for browsers

Export the `Web` preset (single-threaded WebGL2, so any static host works without cross-origin isolation headers):

    godot --headless --path client --export-release Web build/web/index.html

Serve `build/web/` over HTTP(S). Viewer options can be passed in the page's query string:

    https://office.example.com/?server=https://office.example.com
    https://office.example.com/?server=/office&tv=1     # relative server path resolves against the page's origin
    https://office.example.com/?demo=1                  # demo office, no server required

Browser builds cannot bind a localhost OIDC callback, so OIDC servers should enable the device authorization grant
(`auth.device_grant`), or use same-origin proxy/cookie authentication.

## Folders

- `app/`: the app's scripts and scenes (`main.gd` is the entry point).
- `packs/`: the content packs built into the app (`default` is a link to `packs/default/` at the top of the repo).
- `demo/`: the demo office's feed.
- `fonts/`: the emoji font (phones only; computers use the system's).
- `tests/`: the tests above.
