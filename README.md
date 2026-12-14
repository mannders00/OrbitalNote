# OrbitalNote

**Your notes. Your next move.**

OrbitalNote is a polished, free, open-source Org client for desktop and mobile.
Notes, tasks, and a visual calendar, built on your own `.org` files.
Open your existing Org folder or start fresh. No Emacs required.

Work offline without an account. Add **OrbitalNote Workspaces** for encrypted
sync, browser editing, and sharing, or host a folder on your own server.

**Still in preview, with working native apps.** Notes, editing, calendar,
agenda, and encrypted sync are available now. macOS ↔ Android sync has been
tested on real devices.

[**Download**](https://orbitalnote.org/#download)
· [**Documentation**](https://orbitalnote.org/docs/)
· [Releases](https://github.com/mannders00/OrbitalNote/releases)
· [Contribute](CONTRIBUTING.md)

<p align="center"><img src="docs/assets/workspace.png" alt="OrbitalNote with Calendar and Agenda beside project notes, tasks, and a local note graph." width="1200"></p>

## Find your next step

| Here to… | Start here |
| --- | --- |
| Try the app | [Download for your device](https://orbitalnote.org/#download) · [Installation guide](https://orbitalnote.org/docs/installation.html) |
| Make your first notebook | [First-use walkthrough](https://orbitalnote.org/docs/getting-started.html) · [Org essentials](https://orbitalnote.org/docs/org-basics.html) |
| Bring existing Org files | [Workspaces and file ownership](https://orbitalnote.org/docs/workspaces.html) |
| Connect another device | [OrbitalNote Workspaces setup](https://orbitalnote.org/docs/sync.html) · [Multiple vaults](https://orbitalnote.org/docs/sync.html#multiple) |
| Use just a browser | [Open a hosted vault](https://orbitalnote.org/docs/sync.html#browser) · [Run a local editor](https://orbitalnote.org/docs/self-hosting.html#local) |
| Keep using Emacs | [Background sync and start at login](https://orbitalnote.org/docs/daemon.html) |
| Host a folder on a Raspberry Pi | [WireGuard and browser access](docs/self-hosted-sync.md) |
| Share notes | [Invite an editor or viewer](https://orbitalnote.org/docs/sync.html#sharing) · [Publish a read-only copy](https://orbitalnote.org/docs/sync.html#public-links) |
| Ask a question or report a problem | [Email Matt](mailto:matt@masoftware.net) · [Troubleshooting](https://orbitalnote.org/docs/troubleshooting.html) · [Discussions](https://github.com/mannders00/OrbitalNote/discussions) · [Bug reports](https://github.com/mannders00/OrbitalNote/issues/new?template=bug.yml) |
| Explore or contribute to the code | [Building and technical details](#building-and-technical-details) · [Contributing](CONTRIBUTING.md) · [Roadmap](docs/roadmap.md) |

## Download and try it

The app is free; no account is needed for local notes. The
[website download picker](https://orbitalnote.org/#download) selects a build for
your platform. For versioned packages, checksums, and release-specific changes,
use [GitHub Releases](https://github.com/mannders00/OrbitalNote/releases).

| Your device | Build | Getting started |
|---|---|---|
| Mac with Apple Silicon | `darwin-arm64.zip` | M1 or newer. Unzip and move the app to Applications. |
| Intel Mac | `darwin-amd64.zip` | Unzip and move the app to Applications. |
| Windows | `windows-amd64.zip` | x64. Extract the ZIP and open OrbitalNote.exe. Requires WebView2. |
| Linux | `linux-amd64.tar.gz` | x64, Ubuntu 24.04-compatible. Requires GTK4 and WebKitGTK 6.0. |
| Android | `android-arm64.apk` | Android 7+, ARM64. Open the APK and allow installation from your browser. |

macOS builds aren't notarized yet; you may need to allow the app in System
Settings → Privacy & Security after the first launch attempt. Windows builds
aren't Authenticode-signed yet and may show a SmartScreen prompt.

**iPhone and iPad:** the app builds and opens in the iOS simulator. An installable
iPhone preview is still to come. Android is available now.

After installation, open a folder on desktop or start in Android's private
notebook. Create a note, add a TODO heading, and give it a date in the task form.
The [first notebook guide](https://orbitalnote.org/docs/getting-started.html)
walks through the whole flow, including an example workspace you can explore.

## What's here today

### Write, then get out of your own way

Write in a formatted Org editor, or switch to reading preview. Notes save as you
work. Headings, lists, checkboxes, tables, code blocks, and local images all have
a place. Your source stays plaintext, so you can open it in another editor too.

Already using Org with Emacs? Open your existing folder. There's no import or
conversion step. New to Org? Start with a note or the calendar and learn the
format as you go.

### See your day next to your notes

Keep the agenda or calendar beside the note you're working on. Drag a tab to
split the window, resize the panes, and make the workspace yours.

- **Agenda:** today, upcoming, overdue, and all tasks. Check a task off right
  there and its Org heading changes to the done state.
- **Calendar:** day, week, month, and year views. Schedule a task, give it a time,
  or drag a simple event to another day. The actual Org timestamp updates.
- **Live updates:** edit a note and see its tasks update in the other pane.
- **Events:** choose Event in the task form or Set event date in a heading’s
  menu to add a plain active timestamp, without `SCHEDULED` or `DEADLINE`.
  Regular headings stay regular headings; existing TODO states are preserved.

### Find things without losing your place

Search your notes, browse tags, jump through headings, or use quick-open to get
back to a file. Keep multiple notes open in tabs. Light and dark themes,
collapsible sidebars, keyboard shortcuts, and optional Vi controls are included.

### Make it yours

The same real workspace in **Default**, **Terminal**, and **Editorial**. These
captures show nested tasks, LaTeX, Mermaid, Calendar,
Agenda, and local note graph. Click an image to see it full-size.

| Default (Workbench) | Terminal | Editorial |
| --- | --- | --- |
| [![Default theme with rich Org notes and linked-note graph](docs/assets/themes/default.png)](docs/assets/themes/default.png) | [![Base16-inspired Terminal theme with monospace typography](docs/assets/themes/terminal.png)](docs/assets/themes/terminal.png) | [![Editorial theme with warm paper and serif typography](docs/assets/themes/editorial.png)](docs/assets/themes/editorial.png) |
| Balanced, neutral, and focused. | Base16-inspired colors and dense monospace. | Warm paper and expressive serif headings. |

Choose from six distinct families: **Workbench, Terminal, Editorial, Studio,
Focus, and Blueprint**. Each includes **light and dark palettes**, with an option
to follow your system. You can also **[create your own CSS theme](docs/themes.md)**.
Explore the screenshots' Org files in [examples/Connected](examples/Connected).

## Start on your desktop. Pick it up on your phone.

Plan something at your desk, walk away,
open OrbitalNote on your phone later, and check it off. Come back to your desktop
and the note reflects what you did.

### OrbitalNote Workspaces

Keep a journal private and share a project with friends. Each vault has its own
recovery key, members, history, and subscription. You can own several vaults.

[Create a free draft](https://sync.orbitalnote.org/workspaces/) and follow the
instructions under **Billing** to activate hosted sync. If asked to contact an
administrator, email [matt@masoftware.net](mailto:matt@masoftware.net) your
workspace ID. If someone invited you, open their private link with the invited
account instead.

- **US$5/month per hosted vault you own**, each with 1 GB including encrypted history.
- Extra devices and invited editors and viewers are included. Manage or cancel
  each subscription separately through Stripe.
- Edit in the browser, inspect diffs, restore versions and export attributed Git
  history. Publish read-only snapshots of a note or all notes in a vault.
- Use **Storage & history** in the hosted dashboard to preview and remove
  previous versions while keeping the newest 10 or just the latest per file.

**Browser only:** choose **Open in browser** on the dashboard, save and confirm
the recovery key on first use, and wait for **Synced** before closing the tab.
Your other computers can be off.

**Native apps:** open one local folder per vault. In **Settings → OrbitalNote Workspaces**,
choose **Sign in and choose a vault**, check the code, and approve the device.
Create your encryption key on the first device and store it in a password
manager. Invited editors use their own invitation link. The native apps sync the
open workspace; Android catches up when reopened.

### Keep using Emacs or another editor

The separate macOS/Linux `orbitalnote-daemon` preview watches an existing folder
and syncs saved Org files in both directions. The desktop app can stay closed.
Choose **one** command on the computer where you write:

```sh
# An activated OrbitalNote Workspaces vault with a confirmed recovery key
./orbitalnote-daemon -sync hosted ~/Notes

# Or your own server over WireGuard
./orbitalnote-daemon -sync http://10.7.0.1:9241 ~/Notes
```

The local browser editor stays available without opening a window. After the
first connection you can restart offline. Use only one sync program per folder.
See [background sync](https://orbitalnote.org/docs/daemon.html) for pairing,
conflicts and starting at login. The daemon is packaged separately from native releases.

### Host an ordinary folder on a Pi

Run `./orbitalnote-daemon -addr 10.7.0.1:9241 ~/Notes` on the Pi, using its
own WireGuard address. Anyone who can reach that listener can edit. Restrict it
to trusted peers or add `-require-auth` for personal keys. The Pi can read the files.
On a phone, open the URL in a browser, or connect the Android app to the
**Trusted folder daemon** for offline access. See the [Pi guide](docs/self-hosted-sync.md).

[**OrbitalNote Workspaces**](https://sync.orbitalnote.org/workspaces/)
· [Setup guide](https://orbitalnote.org/docs/sync.html)

The app stays free and works offline without a subscription. OrbitalNote Workspaces is
optional. Attachments aren't synced.

## A preview, with room to grow

Feedback and contributions help shape the next release.
Current preview limits:

- Android supports a private notebook and, in recent previews, linked device
  folders through the system picker. Provider compatibility is still being tested.
  Updates preserve the private notebook; uninstalling the app deletes it.
- Org repeaters advance on completion; recorded completions appear in Calendar.
  Multi-day repeating ranges still require source editing.
- This isn't a complete Emacs or Org agenda implementation. There's no Babel
  execution, and some advanced Org constructs won't appear in reading preview.
- iPhone distribution, desktop notarization, and automatic app updates are still
  ahead. There is no installable iPhone app yet.

Found something? [Open an issue](https://github.com/mannders00/OrbitalNote/issues).
Want to talk through an idea? [Join the Discord](https://discord.gg/TdXgh69gwP)
or email [matt@masoftware.net](mailto:matt@masoftware.net).

## Open source, ordinary files

The native client is **GPL-3.0-only**. You can read it, build it, and contribute.
Your notes stay ordinary `.org` files, and OrbitalNote Workspaces isn't required
to build or use the app.

[Contributing](CONTRIBUTING.md) · [License](LICENSE) · [Third-party notices](NOTICE)
· [Name and logo policy](TRADEMARKS.md)

## Building and technical details

<details>
<summary>Build from source, explore the full feature list, and run checks</summary>

### Run the native application

**Apple Silicon testing:** run `bash scripts/build-macos-arm64.sh` from the repository root. This creates
an ARM64 `.app` and ZIP with ad-hoc signing. See [Mac testing](docs/macos-testing.md)
for prerequisites and the native test checklist. macOS ARM64 builds are packaged
and verified locally; CI also builds Intel macOS, Windows and Linux packages.

Requirements: Go **1.26+** and the platform's Wails v3 native dependencies.
There is no frontend install/build step and no Node.js requirement.

```sh
# Debian 13 / Ubuntu 24.04 Linux (GTK4 backend)
sudo apt-get install libgtk-4-dev libwebkitgtk-6.0-dev

go run ./app
# Or open an existing workspace immediately:
go run ./app /absolute/path/to/Notes
# Explore the included ordinary Org files:
go run ./app ./examples/Welcome
```

The sample files are editable; use a copy if you want to keep the examples
unchanged. The workspace chooser remembers its last successful folder under the
OS user configuration directory. All note writes happen only in the workspace.

macOS needs Xcode command-line tools. Windows needs the current Wails v3 build
prerequisites and WebView2. See [Wails installation](https://v3.wails.io/quick-start/installation/).
The dependency is pinned to **v3.0.0-beta.25**, not Wails v2.

### Android device testing

With an Android SDK/NDK, Java 21, and a USB-debugging-authorized ARM64 phone:

```sh
bash scripts/build-android.sh --install
```

This builds and installs a standalone debug APK with a persistent **Test Notebook**
on the device. See [Android testing](docs/android-testing.md) for setup and limitations.

### iOS simulator and mobile releases

With Xcode installed, run `bash scripts/build-ios.sh` to create an ARM64 iOS
Simulator bundle. The app launches with a persistent private notebook. Real iPhone
distribution needs Apple signing and TestFlight setup. GitHub Actions produces
Android and iOS Simulator artifacts; see [mobile releases](docs/mobile-releases.md)
for Android release-signing secrets and distribution details.

### Browser development host

Useful for UI development and automated browser checks without a native display:

```sh
go run ./app/dev -workspace ./examples/Welcome
# Open http://127.0.0.1:9240
```

This binds loopback and serves the same frontend and application services. It
checks request Host/Origin and accepts only JSON POST API requests. It is a
development tool, not the hosted sync service. Native builds use Wails'
in-process bridge and do not start this HTTP server.

## Working functionality

- Open an existing folder; recursive collapsible file tree; create notes/folders;
  rename/move notes and folders; confirmed file deletion and empty-folder removal.
- Tabs, fuzzy quick-open, recently opened file paths, command palette, light/dark/
  system appearance, responsive navigation, outline, properties and local backlinks.
- Compact neutral-gray UI with a blue accent; independently collapsible sidebars,
  persistent desktop layout preferences, and dismissible drawers on narrow screens.
- Actual Org source editing with a locally bundled CodeMirror editor and undo;
  heading sizes, bold/italic/underline/strike markup with literal source markers,
  and clickable heading task checkboxes. Only the TODO keyword is colored red;
  soft word wrap and a book/pencil button to toggle reading and editing. Edits
  auto-save after a 600 ms typing pause, preserving untouched source and mixed
  line endings. Cmd/Ctrl S saves immediately; wrapping never inserts newlines.
- Files, Agenda, Calendar, Search, Tags and Settings stay open as closable tabs.
  Drag a tab to a pane edge to split left/right or above/below; drop in the middle
  or onto a tab strip to move it into that group. Drag dividers to resize. Tabs and
  split layouts are restored per workspace. Calendar and Agenda refresh after
  auto-saves, so they can remain visible beside the note you are editing.
- Optional Vi mode in Settings: composed motions/counts, text objects (`ciw`,
  `di"`, `yap`), linewise selection, dot-repeat, character finds, undo/redo,
  heading folds, and basic macros (`qa…q`, `@a`, `@@`, `3@a`). `/` and `?`
  search from a bottom prompt; `n`/`N` repeat. Cmd/Ctrl S still saves.
- Cmd/Ctrl F opens the bottom find/replace bar, with or without Vi mode.
  Includes regex capture replacements (`$1`, `$2`, `$&`), match navigation,
  case/whole-word options, and replacement limited to a captured selection.
  See the [editing reference](docs/editing.md) for keys and supported behavior.
- On macOS, the native title bar uses the editor background and follows in-app
  light/dark changes. Other platforms currently retain native title-bar styling.
- Preview through `go-org`: headings, inline markup, lists/checkboxes, tables,
  quotes, source blocks, rules, timestamps, TODOs, tags and property drawers.
  Chroma highlights source blocks. Local PNG/JPEG/GIF/WebP images load through the
  confined filesystem service. External links open in the system browser.
- Search filenames and source text, including headings, TODO states, tags and
  properties; results jump to source lines. Tag browsing includes headings and
  `#+FILETAGS`, including files without headings. Counts include each heading tag
  occurrence and each file-level tag once per file.
- Tags offers eight cohesive colors with stable automatic defaults and per-workspace,
  device-local overrides. Agenda and month events use the first heading tag, then
  the first file tag as fallback; day/week agenda lists use the same colors.
- Drag files or folders in the file tree onto a folder or the Workspace root row
  to move them on disk. Open tabs retain unsaved edits and follow the new paths.
  Existing destinations are rejected. This is internal tree dragging, not OS file import.
- Agenda: today, upcoming, overdue and all tasks; filter by planning type, file,
  tag or state. Mark tasks done directly, respecting custom TODO sequences.
  Completed tasks are excluded. Entries navigate to source headings.
- Calendar: day/week time grids, month grid and year overview. Optional start/end
  times produce duration-sized, overlap-aware blocks backed by Org timestamps
  such as `<2026-09-26 09:00-10:30>`. Completed events remain visible with
  strikethrough. Click a time slot to schedule a task; drag simple non-repeating
  events between month cells to modify their actual source dates.
- Alt T opens task details for the selected heading, preserving its body, tags,
  priority and children. The single-column form has a calendar, expandable note
  location, repeat presets, and native time inputs. Start times default to a
  30-minute block; adjust the end or choose a duration. End times stay on the same day.
- Cmd/Ctrl 1–9 selects a tab in the focused pane. Tabs and sidebar controls share
  the top bar. macOS press-and-hold character previews and automatic text
  corrections are disabled for this application.
- Structured heading/subtree promotion, demotion and sibling movement; configured
  TODO cycling; schedule/deadline edits; timestamp/link insertion; checkbox and
  indentation commands. Commands splice source rather than rewriting an AST.
- Recursive fsnotify watching, debounce, atomic-save handling and a 30-second
  reconciliation fallback. Rename/move becomes an updated index/tree.
- SHA-256 revision checks, same-directory temporary writes, file flush and rename,
  preserved permissions, symlink/path confinement. Stale saves/deletes fail without
  overwriting the external version. Dirty tabs offer save-copy/reload resolution.
- Native quit flushes pending auto-saves; conflicts or failed saves retain the
  buffer and require confirmation before discarding edits on quit or tab close.

### Keyboard

| Action | Shortcut |
|---|---|
| Save | Ctrl / Cmd S |
| Find file | Ctrl / Cmd O |
| Run command | Ctrl / Cmd P |
| Settings | Ctrl / Cmd , |
| New note | Ctrl / Cmd N |
| Toggle left / right sidebar | Ctrl / Cmd Shift L / R |
| New heading | Alt Enter |
| Promote / demote subtree | Alt Left / Right |
| Move subtree | Alt Up / Down |
| Edit task at selected heading | Alt T |
| Select tab in focused pane | Ctrl / Cmd 1–9 |
| Close focused tab | Ctrl / Cmd W |
| Indent / outdent | Tab / Shift Tab in source |

All editor commands are also available through the mouse-accessible command
palette. Scheduling, deadlines, timestamps and links use dialogs.
Application shortcuts can be reassigned or cleared in Settings → Keyboard shortcuts.
The palette and button hints reflect your saved bindings. Use the heading chevrons
or the palette's fold/unfold commands to collapse a heading and its subtree in
editing or reading mode. Folding changes only the view, never the Org source.

## Boundaries and known limitations

- Repeaters advance on completion and project future occurrences. Complex Org
  agenda semantics, diary expressions and inherited settings are not implemented.
  Projected occurrences cannot be dragged or resized independently.
- No Babel/Lisp execution, remote includes, raw executable HTML, automatic remote
  image fetching, encrypted-subtree editing or custom exporters.
  Unknown source stays intact; preview may omit unsupported constructs.
- Only UTF-8 notes up to 8 MiB are editable. go-org has a 64 KiB per-line parser
  limit; affected files remain accessible as source with a preview fallback.
- Hidden directories/files and symlinks are not indexed. Backlinks currently
  resolve relative file paths, not Org ID links. Link targets are not rewritten
  automatically when files move. External renames do not automatically retarget
  an already-open tab; its buffer is retained for explicit resolution.
- The native editor has no durable journal for unsaved buffers. Hosted browser
  editing has encrypted pending-edit recovery and version history. The native
  frontend checks index version once per second.
- Revision rechecks cannot provide atomic compare-and-swap against uncooperative
  external processes on a normal filesystem. There remains a small check/rename
  race. File-provider/mobile atomicity needs separate implementation and tests.
- Android supports private and linked-folder workspaces. Linked iOS folders and
  installable iPhone builds are not yet available. Mobile file-provider behavior
  still needs broader physical-device testing.
- Installer integration, signing/notarization, auto-update, screen-reader auditing,
  comprehensive mobile device testing and release performance gates remain open.

Use your preferred external editor or filesystem sync tool with the workspace.
On external changes, clean tabs reload and dirty tabs retain their buffers.
Hosted sync is a separate, optional convenience, maintained independently
of this GPL client. It is not needed to build or use OrbitalNote.

## Checks

```sh
bash scripts/check.sh
# Headless core tests without GTK:
go test ./internal/...
# On a supported machine:
go test -race ./internal/...
# Optional JavaScript source-preservation tests:
bun test app/ui/editor.test.js
# Actual native WebView / Go bridge integration check on Linux:
xvfb-run -a go run ./scripts/native-smoke ./examples/Welcome
```

`scripts/browser-smoke.mjs` tests editing/saving, dirty conflicts, reload, preview,
search, calendar views, quick-open, dark appearance and narrow layouts using
Playwright against the dev host and a disposable example copy. Playwright is a
development-only tool; it is not an application dependency. Setup is documented
at the top of that script.

CI runs Go core tests with the race detector on Linux x86-64, verifies the editor
bundle, and compiles the native application on Linux, macOS and Windows.

## Unsigned local packaging

```sh
bash scripts/package-local.sh
```

Produces a native preview artifact under `bin/`, plus third-party license files.
Linux artifacts require compatible GTK4/WebKitGTK libraries; they are not
universal static executables. macOS packages are ad-hoc-signed `.app` bundles;
Windows packages require WebView2. These are preview builds, not notarized or
Authenticode-signed releases.

## Layout and dependencies

```text
app/                  Wails v3 host, embedded vanilla frontend, dev host
internal/orgdoc/       Existing Org parser + safe rendering/source edits
internal/orgdate/      Civil dates, times, ranges and repeater metadata
internal/workspace/    Confined disk store, index, watchers and services
docs/                 Architecture, staged roadmap and mobile feasibility gate
scripts/              Checks, native/browser probes, unsigned packaging
examples/             Ordinary sample Org workspace
```

Direct dependencies are deliberately focused: Wails v3 (native host), go-org
(mature Org parsing/rendering), fsnotify (filesystem events), bluemonday (HTML
sanitization), Chroma (source-block highlighting), and Go's x/net HTML parser
(inert image rewriting). CodeMirror is bundled locally for source editing; there
are no CDN scripts or frontend framework dependencies.

Start with [architecture](docs/architecture.md), [delivery stages](docs/roadmap.md),
and the [mobile feasibility gate](docs/mobile-feasibility.md).

</details>
