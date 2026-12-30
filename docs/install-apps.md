# Installing the apps (Mac and Windows)

What people download, where the download links point, and the words that tell them how to open an app the first
time. The web site's download area and an office's invite page (`/join`) use these words. Phones come later.

> **There is no release yet**, so the links below do not work until then. You do not need an app: the office runs in your
> browser, on a computer or a phone, at `/world` on its address.

## The download links

Each release (`.github/workflows/release-apps.yml`, for a version tag) attaches files whose names never change. So
these addresses always give the newest release (pre-releases do not count):

| app | address |
|---|---|
| Mac (disk image) | https://github.com/nanocoai/agentontheboard/releases/latest/download/agent-office-macos.dmg |
| Windows (installer) | https://github.com/nanocoai/agentontheboard/releases/latest/download/agent-office-windows-setup.exe |
| Windows (zip, no installer) | https://github.com/nanocoai/agentontheboard/releases/latest/download/agent-office-windows.zip |
| every release, with `SHA256SUMS.txt` | https://github.com/nanocoai/agentontheboard/releases |

- **The web site**: put the Mac and Windows (installer) addresses in `downloads.mac` and `downloads.windows` in
  `site/site.config.json` after the first release. Until then they stay empty, and the site says "coming soon".
- **An office's invite page**: its "Download Agent Office" button goes to the office's `download_url`
  (`OFFICE_DOWNLOAD_URL`). Point it at the web site's download area (`https://agentontheboard.dev/#apps`), where
  the words below are, rather than at a file.

## Words for the web site's download area

**Mac**

> Download Agent Office for Mac, open the file, and drag Agent Office to Applications.
>
> The first time you open it, your Mac asks you to confirm it, because the app is not signed by Apple yet. You do
> this only once:
>
> - **macOS 15 or later**: open Agent Office. When your Mac says it cannot check the app, choose **Done**. Open
>   **System Settings**, then **Privacy & Security**. Near the bottom, next to the message about Agent Office,
>   choose **Open Anyway**. Choose **Open Anyway** again, then enter your password (or use
>   Touch ID). The button is there for about an hour after you try to open the app.
> - **macOS 14**: in Applications, right-click (or Control-click) Agent Office and choose **Open**, then choose
>   **Open** again.

**Windows**

> Download the installer and open it. It installs Agent Office for you only, so it needs no administrator.
>
> The app is not signed yet, so you may see two warnings. You do this only once:
>
> - If your browser says the file is not commonly downloaded, choose **Keep**. In Edge: choose the three dots next
>   to the download, then **Keep**, then **Keep anyway**.
> - If Windows says "Windows protected your PC", choose **More info**, then **Run anyway**.
>
> Prefer no installer? Download the zip, unpack it to a folder of your own, and open Agent Office.exe there.

## Words for an office's invite page (`/join`)

Shorter, under "Download Agent Office" (in an office that opens in the browser it is under "The older app"). The page can
show only the visitor's system (from the browser's `navigator.userAgentData.platform` or `navigator.userAgent`), or both
lines.

> **Mac, the first time**: if your Mac says it cannot check Agent Office, open System Settings, then Privacy &
> Security, and choose **Open Anyway**. (On macOS 14: right-click the app and choose **Open**.)
>
> **Windows, the first time**: if you see "Windows protected your PC", choose **More info**, then **Run anyway**.
>
> When the app is installed, come back to this page and choose **Open in Agent Office**.

The last line matters on the Mac: when macOS stops an app's first start, the invite link that started it is lost,
so the person opens the link once more.

## When the apps are signed

- **Mac**: with the signing secrets (`client/README.md`, "Releases"), the app is signed and notarized by Apple. Then
  the Mac words above go: macOS asks only "Agent Office is an app downloaded from the Internet. Are you sure you
  want to open it?", and people choose **Open**. Keep the drag to Applications.
- **Windows**: the Windows app is not signed for now, so its words stay. A signed installer still shows the
  SmartScreen warning until the certificate is known, so the words stay for a while after that too.

## What happens next (the same on Mac and Windows)

1. The person chooses **Open in Agent Office** on the invite page. The app opens and shows the office's name and
   **Sign in with GitHub**, with the address the browser opens for it. Nobody types an address.
2. The browser opens the office's sign-in page, which sends the person on to GitHub. When it says "You are signed
   in", the person goes back to the app (on a computer the app comes to the front by itself), and the office opens.
3. When something is wrong (the office is offline, the person is not a member yet, the app is too old), the app
   says so in plain words with the next step: Try again, Sign in again, or Get the new version.

A world on a hosted service (`auth.type: oidc`, [auth.md](../spec/docs/auth.md)) signs in through that service's
hub, not GitHub: the app shows **Sign in**, and the browser opens the hub's sign-in page, with the ways that hub
offers. The rest is the same: when the page says the person is signed in, they go back to the app, and the world
opens. The app's menu then has **My worlds**, which opens the hub's page with all the worlds of the person. The app
offers the same when the world was deleted while it was open: "This world is gone." **Invite friends**, in the menu too,
opens the world's own page at the hub, where the link for friends is. **Sign out**, also in the menu, forgets the app's
sign-in for all the worlds of that hub on this device, and the app goes back to its first screen. At the next sign-in,
the hub asks which account to use, when the browser is still signed in there: **Continue** with that account, or **Use
another account**, which signs the browser out at the hub and opens the hub's sign-in again (with Google, its list of
accounts). The app asks the same after the hub said no to the account (a person who is not in the world yet, say).

An invite to such a world is a page of the hub. The person opens it in the browser, joins there, and then chooses
**Open in the app**. Someone who pastes the invite into the app first is not lost: the app says that it opens in the
browser and has a button for it.

The Windows installer registers invite links when it installs, so a link works even before the app's first start.
The zip registers them at the app's first start.
