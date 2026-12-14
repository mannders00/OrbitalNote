# OrbitalNote 1.0.0-beta.21

This is a prerelease of OrbitalNote 1.0.

## New in this beta

- **macOS:** The close, minimize, and zoom buttons stay in place when you move the pointer, scroll, or switch tabs.
- **Tablets and web:** The side ribbon now starts at the top of the screen. Phones keep their bottom navigation.
- **OrbitalNote Workspaces:** The app checks that it received a device code and sign-in link before starting approval.
- **Using Emacs or another editor?** The [background sync guide](https://orbitalnote.org/docs/daemon.html) explains how to sync an Org folder with the desktop app closed. The macOS/Linux daemon is a separate download.

## Included from beta.20

- **OrbitalNote Workspaces**: sign in and choose a vault from Settings. Connect a different local folder for each vault.
- Create a vault, manage billing, or open the [encrypted browser editor](https://sync.orbitalnote.org/workspaces/). Keep your recovery key in a password manager. To join as an editor, accept the owner’s invitation in the browser and paste the private link into the app.
- Connect to a trusted folder daemon with just its URL, or enter a personal key if the owner requires one. Native saves trigger an immediate sync check.
- See [setup and pricing](https://orbitalnote.org/docs/sync.html). Hosted vaults are US$5/month each, including other devices and invited members. The local app stays free.

## Included from beta.19

- On touch screens, tap a heading row to show its actions button and tap again to hide it. The chevron folds without a lingering highlight. On headings with nothing to fold, the actions button takes the chevron’s place.
- Raw Org source shows heading bodies, nested lists, and drawers in full. Fold commands are disabled there. Switch back to the formatted editor or preview to use your folds again.

## Included from beta.18

- Use the chevron to fold or expand a heading. Plain clicks on titles and stars no longer fold. On touch devices and in narrow panes the controls sit on the right, so placing the caret does not shift the title. Tap a preview title on touch to reveal its actions.
- Click the label or date of a Scheduled, Deadline, or Event entry to edit its task. Moving the caret into a metadata line reveals that line’s source while other headings stay formatted.
- Click checklist text to edit it, or the box to toggle it. Nested lists have a deeper visual indent without changing the saved Org file.
- Switching from preview to edit and back now restores the exact preview scroll position when you haven’t scrolled in the editor.

## Included from beta.17

- Configurable preview heading-action shortcuts and optional touch long-press actions.
- New soft white writing bars app icon and updated horizontal spacing in the editable note header.

## Included from beta.16

- Align heading controls, task badges, and titles on the first line in both editor and preview, including when the title wraps.
- Give the Android launcher icon more padding so the page and orbit sit farther from the edge of circular masks.

## Included from beta.15

- Center TODO badges in both the editor and preview when WebKit cannot measure the heading font reliably. Systems that support the precise alignment keep their existing appearance.

## Included from beta.14

- Heading actions stay next to the heading text, with the optional fold chevron to their left in both the editor and preview.
- Heading actions now open with **Planning → Edit task…** as the first choice.

## Included from beta.13

- Updated graphite page and blue orbit icon with two bold note lines, making the page easier to recognize at launcher sizes.

## Included from beta.12

- New outlined note and blue orbit logo. Desktop tiles retain their subtle depth; Android launcher artwork is flat and adapts to the device mask.
- Heading asterisks in the formatted editor no longer depend on a cap-height calculation that can leave them invisible in older WebKit versions.

## Included from beta.11

- Open today's journal entry from the ribbon, command palette, or today's Calendar view. Choose the journal file in Settings; entries use ordinary Org date-tree headings.
- Customize the ribbon with your preferred views and commands. Sidebar toggles stay in the top corners when notes are split.
- Keep native macOS window controls in the merged tab bar. Mobile Agenda and Calendar navigation buttons no longer stay highlighted after a tap.
- Improve preview heading folding after omitted sections and show clock records as compact Activity rows.

## Included from beta.10

- Undo and redo saved task changes across Agenda and Calendar, including task
  completion, edits, clock changes, and rescheduling. Reopen a just-completed
  recurring occurrence without advancing the schedule again.
- Create tasks in Calendar reading mode from the all-day row. Agenda now uses
  the same TODO/DONE badges as note headings.
- Show file properties and keywords together. Moving the editor cursor into
  the file header reveals its Org source. Explicit titles no longer replace
  the toolbar filepath. Heading focus hides the file-header divider.
- Fix heading alignment under macOS page zoom and render checkboxes in place
  of unordered list markers.
- Keep the desktop ribbon at narrow window widths, use footer navigation on
  phone layouts, and reclaim space in the merged macOS title bar.

## Included from beta.9

- Restore hover-to-reveal list and checklist fold chevrons in the desktop source
  editor. Cursor-based reveal is limited to touch devices; reading view retains
  desktop hover and touch tap behavior. Keyboard focus keeps controls available.
- Preserve the normal inactive list spacing and mobile active-subtree behavior
  introduced in beta.8.

## Included from beta.8

- Remove the permanent fold-control gutter from lists and checklists. Inactive
  source bullets align with paragraph text; standalone bullets need no extra space.
- On desktop, reveal list controls in the existing margin without shifting text.
  On narrow screens, cursor placement in source or tapping a preview item makes
  room temporarily by shifting the active item and its nested content together.
  Leaving the item restores its normal indentation; siblings stay in place.

## Included from beta.7

- Fix nested bullet, numbered, and checklist indentation in source and reading
  views. Fold controls no longer push parent items farther right than their
  children or misalign them with sibling items.
- Show source list fold controls only on the cursor's line (or while a control
  has keyboard focus). Revealing, folding, and expanding controls preserves
  text positions on desktop and touch devices.

## Included from beta.6

- Complete internal note links inline by typing `[[` or `[[file:`. Search
  workspace files, navigate with arrows or Ctrl-N/Ctrl-P, and accept with Enter
  or a tap. Insert relative paths and place the cursor in the link's label.
- Use mouse back/forward buttons with the active note's navigation history.
- Reclaim mobile reading space: heading controls shift the active line only
  when revealed. Keep both controls visible while operating them, use compact
  centered action buttons, and expand inline ellipses without revealing controls.
- Give checklist folds their own space before the bullet/checkbox, inline
  expand ellipses, and continuous hover targets.
- Center desktop editing and preview on an 800px text column with equal side
  spacing; retain compact, balanced insets in narrow panes.
- Match Agenda and Calendar page spacing and New task button placement.
- Stop automatically focusing action buttons and settings dropdowns on page
  navigation. Enter on Agenda or Calendar opens New task.
- Make the task calendar one Tab stop. Arrow keys select dates immediately,
  Page Up/Down changes month, and Enter validates and saves the modal.
- Put Event/Scheduled/Deadline at the bottom of the task form as one Tab stop;
  arrow keys change type, Space cycles, and Enter saves. Remove the all-day hint.
- Refine the settings icon into a symmetrical circular gear.
- Default general New task actions to Scheduled, all day, today; default undated
  tasks to today when editing and preserve the cursor when saving unchanged tasks.
- Open a file in a new tab with Shift+Enter in the file picker.

## Included from beta.5

- Fix heading controls being clipped in mobile portrait source mode.
- On touch devices, show source heading controls at the cursor's heading.
  In preview, tap heading text to reveal or hide controls; tapping elsewhere
  hides them. TODO buttons retain their task-toggle behavior.
- Preserve mouse-hover controls and extend their hover area across the gutter,
  so entering the button area directly reveals them.

## Included from beta.4

- Center explorer folder labels, chevrons, and action buttons on desktop and mobile.
- Keep the Outline overlay below its pane's tabs, matching the explorer's mobile
  top alignment and preventing its shadow from bleeding into the tab strip.

## Included from beta.3

- Adjust source heading asterisks downward by 0.17em in the native Android app
  to compensate for the system monospace font's raised glyph. Heading text,
  fold controls, and line spacing retain their positions.

## Included from beta.2

- Align heading action icons with fold chevrons in source and reading views,
  including mobile layouts.
- Improve browser-demo startup with streaming WebAssembly instantiation and
  parallel frontend module preloading, retaining buffered compatibility fallbacks.
- Add local demo startup timings for diagnosing slower devices and browsers.
- Update release builds to supported macOS runners.

## Included from beta.1

- Per-tab Back/Forward navigation beside the filename. Internal links and the
  file picker continue the current history; Agenda and Calendar open fresh tabs.
- Focused headings retain their styling, controls, and nested folds. Fix fold
  restoration errors and ellipsis clicks expanding invisible headings.
- Shared Agenda/Calendar filters and saved views, consistent compact toolbars,
  responsive filter controls, and improved touch calendar interactions.
- Six distinct themes with light and dark appearances: Workbench, Terminal,
  Editorial, Studio, Focus, and Blueprint.
- Refined task editing, date and repeat controls, and in-place deletion confirmation.
- Reordered Settings with OrbitalNote Workspaces first, shared searchable dropdowns, and keyboard
  shortcuts at the bottom.
- A disposable browser demo built from the real frontend and Go engine using
  WebAssembly, with in-memory edits and reset-on-refresh behavior.

## Availability

Native downloads cover macOS (Apple Silicon and Intel), Windows x64, Linux x64,
and Android ARM64. macOS builds are ad-hoc signed and not notarized. iPhone and
iPad installation builds are not included.

## Earlier preview improvements

## Source links and platform icons

- Show source links as their label until the text cursor enters or selects them,
  revealing the full Org syntax for editing without changing the saved text.
- Open the link at the cursor with configurable Cmd/Ctrl+Enter. Internal note
  links replace the current tab after saving; external links open in the browser.
- Replace stale Android launcher assets with the Electric sky artwork, including
  adaptive layers and all five legacy densities. Generate all platform icons
  together and check their freshness before release builds.
- Remove the desktop tile edge from iOS and Android artwork so mobile launcher
  masks provide the outer shape.

## Events, calmer dialogs, and editing polish (preview.26)

- Add **Event** beside Scheduled and Deadline, plus **Set event date…** in
  heading actions. Event dates use plain active Org timestamps and work for
  regular headings as well as TODOs. Existing events can be edited from Agenda
  or the heading menu; unrelated text, drawers, and timestamps are preserved.
- Refine task-dialog padding, column spacing, and the separate time-control row.
- Allow zoom in/out and actual-size shortcuts while dialogs are open, including
  the shifted Cmd/Ctrl-plus spelling. Add space below the task title and around
  the Event / Scheduled / Deadline selector.

- Refresh the native app icon with the selected Electric sky artwork.
- Collapse or expand the all-day section in day/week calendars. The control
  shows the number of entries and remembers the choice on this device.
- Replace the clocked heading's blue edge with a compact clock-status badge.
- Refresh checklist fold bindings reliably when a checked item's rendered label
  is reused after source offsets change, including compact list markup.
- Keep Vim navigation inside a focused heading's visible line range. Preserve
  the final empty line's caret so opening a new line at the focused boundary
  does not redirect typing to the preceding line.
- Make Vim linewise deletion at a focused heading's end remove the actual line
  while preserving the following hidden heading, including empty lines and counts.
- Use matching segmented controls for task placement and planning type, with
  spacing between the two groups.
- Contain dropdown scrolling at list boundaries. Keyboard option navigation
  scrolls only the option list rather than the surrounding modal or page.
- Arrange task dialogs into location and planning columns on laptops, with an
  always-visible calendar at the top right and on-demand repeat-syntax help. Dialog headers and actions stay
  visible while long bodies scroll; narrow screens use a single column.
- Show shared dropdown lists in a top-layer overlay anchored to their input.
  Lists can extend beyond the modal, size to the app viewport, and open upward
  when there is more room above the field.
- Vim `o` on a folded heading or list opens a visible line after the complete
  subtree, preserving the original fold and any nested folds.
- Update the repository README with first-use documentation, current downloads,
  and clearer paths for users and contributors arriving from the website.

## Included from earlier previews

- Focused headings now support source and reading modes with the normal preview
  controls, limited to the selected subtree. **Show whole file** is a quiet
  control beside the filename. Focused editing protects the root marker and
  expands shallow headings to child level.

- Add a **Prepend / Append** toggle below Parent heading. It remembers your
  choice per workspace/device and inserts at the start or end of that nesting
  level, preserving parent notes and existing child subtrees.

- Standardize selectors on the **New task → Org file** combobox, with inline
  search and a floating results list.
- Place the chevron inside the field, vertically centered.
- Use one component for task files, parent headings, folders, internal-link
  destinations, and priorities, with consistent keyboard navigation.
- Keep free-form task file paths supported; fixed-choice selectors restore the
  selected value if a search is dismissed.

Includes the file-management, navigation, and folding improvements from preview.24:

## File management and navigation

- Move files by dropping anywhere inside an expanded folder, with a full-folder
  destination highlight. Empty sidebar space targets the workspace root.
- Create, copy, rename, and move notes with separate name and folder fields,
  automatic `.org` extensions, destination previews, and duplicate-name feedback.
- Folder menus offer new notes and subfolders. Sidebar file menus focus on file
  operations; folding and split-view actions remain in the open note's menu.
- Shared searchable modal pickers replace native dropdowns. Folder chevrons are
  aligned with their labels and have no animation.
- Jump to headings with **Cmd/Ctrl+Shift+O**, with parent context and line numbers.
  Folded targets are revealed in source and preview modes.
- Insert internal links using an existing-note picker that generates relative paths.
- Follow bracketed source links with **Cmd-click on macOS** or **Ctrl-click on
  Windows/Linux**, including cross-file heading targets. Agenda and calendar task
  links display clickable labels.

## Folding and outline fixes

- Consistent heading, list, and checklist fold controls in source and preview,
  with hover/focus visibility, aligned controls, and folded-content ellipses.
- Cmd-click on macOS or Ctrl-click on Windows/Linux recursively folds or unfolds
  nested headings and lists. Ordinary clicks retain descendant fold states.
- Fix #60: empty headings no longer clear the outline. They appear as
  **Untitled heading**, with working hierarchy and navigation.

See the [editing guide](https://github.com/mannders00/OrbitalNote/blob/main/docs/editing.md)
and [changelog](https://github.com/mannders00/OrbitalNote/blob/main/CHANGELOG.md).
Local validation includes project checks and browser regressions for navigation,
file management, task links, pickers, folding, and empty headings.

## Self-hosted OrbitalNote Workspaces

Includes the self-hosted server selector introduced in preview.23. Choose
**Settings → OrbitalNote Workspaces → Service → Self-hosted encrypted server**
and enter your server's HTTPS origin. For a folder daemon, choose **Trusted folder daemon**.

This client is tested by the release workflow against
[OrbitalNote Workspaces daemon 0.1.0-preview.1](https://github.com/mannders00/orbitalnote-sync/releases/tag/v0.1.0-preview.1).
The products have independent versions and licenses: GPL-3.0-only for the client,
Sustainable Use License 1.0 for the daemon. Self-hosted accounts need no subscription.
See the [self-hosting guide](https://github.com/mannders00/OrbitalNote/blob/main/docs/self-hosted-sync.md).

## Downloads

- **macOS Apple Silicon:** `darwin-arm64.zip`
- **macOS Intel:** `darwin-amd64.zip`
- **Windows x64:** `windows-amd64.zip` (requires Microsoft WebView2)
- **Linux x64:** `linux-amd64.tar.gz` (Ubuntu 24.04-compatible; GTK4 and WebKitGTK 6.0)
- **Android ARM64:** `android-arm64.apk` (Android 7+, linked folders or private notebook)
- **iOS ARM64 Simulator:** workflow artifact for developers, not installable on iPhone.

Extract archives before opening the app. Downloads include SHA-256 checksums and
license notices. macOS previews are ad-hoc signed, not Apple-notarized; Windows
previews are not Authenticode-signed. OS approval prompts may appear.

Android retains the existing release signing configuration for update continuity.
See [Android testing](https://github.com/mannders00/OrbitalNote/blob/main/docs/android-testing.md)
and [shared settings](https://github.com/mannders00/OrbitalNote/blob/main/docs/workspace-settings.md).
Physical-device linked-folder and third-party-provider checks remain pending.

The app works offline without an account. [OrbitalNote Workspaces](https://sync.orbitalnote.org/workspaces/)
costs US$5/month for each hosted Org vault you own, including 1 GB per vault,
browser editing, extra devices and invited collaborators. Owners can manage
retained revisions in **Storage & history**. Attachments stay local. Mobile sync
runs while foregrounded.
