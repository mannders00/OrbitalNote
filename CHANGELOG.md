# Changelog

## 1.0.0-beta.21 — 2026-12-13

- Keep macOS window controls steady during cursor movement, scrolling, and tab changes.
- Extend the side ribbon to the top on web and tablet layouts. Phones keep bottom navigation.
- Check device sign-in responses before showing an approval code or opening a browser.
- Document how to sync an existing Org folder while the desktop app is closed using the separate macOS/Linux daemon.

## 1.0.0-beta.20 — 2026-12-13

- Connect a different local folder to each OrbitalNote Workspaces vault. Approve a device in your browser, confirm the recovery key, or join with an editor invitation.
- Sync to a trusted folder daemon by URL, with a personal key when required. Native saves now wake sync immediately, and Settings shows the last successful check.
- Keep local Org paths out of browser link destinations and update read-only controls when a member’s role changes.

## 1.0.0-beta.19 — 2026-12-10

- On touch screens, tap a heading row to show or hide its actions. Headings without a chevron use that space for the menu. Folding rotates the chevron without leaving a touch highlight.
- Raw Org source now shows unfolded text and disables folding. Switching back restores applicable folds after edits and keeps the current selection visible.

## 1.0.0-beta.18 — 2026-12-10

- Fold headings with a dedicated chevron. On touch devices, tap a preview title to reveal its actions without folding it.
- Edit Scheduled, Deadline, and Event entries by clicking the label or date. Entering metadata reveals only the current line.
- Improve checklist caret placement, blank-line clicks between headings, and indentation for nested lists.
- Preserve the exact reading position when switching from preview to edit and back.

## 1.0.0-beta.17 — 2026-12-03

- Fold headings from their titles in preview, or from the stars or a Cmd/Ctrl-click on the title in formatted source.
- Add configurable preview heading shortcuts and optional long-press heading actions on touch devices.
- Update the app icon and add a small horizontal inset to the editable note header.

## 1.0.0-beta.16 — 2026-11-30

- Use shared first-line alignment for task headings in editor and preview.
- Increase padding around the Android launcher artwork.

## 1.0.0-beta.15 — 2026-11-30

- Add a fallback for heading badge alignment on older WebKit versions in edit and preview modes.

## 1.0.0-beta.14 — 2026-11-30

- Put the optional fold chevron to the left of the heading action button and make Edit task the first action under Planning.

## 1.0.0-beta.13 — 2026-11-30

- Update the app icon to the two-line graphite page and blue orbit design.

## 1.0.0-beta.12 — 2026-11-30

- Replace the app icon with a flat outlined note and blue orbit, keeping shading on the desktop tile.
- Fix invisible heading asterisks when WebKit cannot resolve the heading cap-height calculation.

## 1.0.0-beta.11 — 2026-11-29

- Add configurable Org date-tree journals and customizable ribbon buttons.
- Restore native macOS controls in the merged title bar and keep sidebar toggles in the top corners of split layouts.
- Fix sticky touch highlights in planner navigation, preview folds after omitted headings, and the layout of expanded clock records.

## 1.0.0-beta.10 — 2026-11-28

- Add shared Agenda and Calendar undo/redo, recurring completion reversal,
  and all-day task creation in Calendar reading mode.
- Refine heading and checkbox alignment, including under native macOS zoom.
- Reveal raw file metadata while editing it, keep filepaths independent of
  note titles, and hide the file-header divider in heading focus.
- Update mobile navigation, planner controls, and the merged macOS title bar.

## 1.0.0-beta.9 — 2026-11-16

- Restore desktop source list/checklist fold chevrons on mouse hover. Limit
  cursor-triggered reveal to touch devices and retain keyboard-focus visibility.
- Preserve list indentation and mobile active-subtree spacing from beta.8.

## 1.0.0-beta.8 — 2026-11-16

- Remove permanent list/checklist fold-control spacing so inactive source bullets
  align with ordinary paragraphs, including standalone non-foldable bullets.
- Match heading controls: use the existing desktop margin; on narrow screens,
  temporarily shift only the active item and its subtree when revealing controls.

## 1.0.0-beta.7 — 2026-11-16

- Fix list fold-control spacing so nested bullets, checklists, numbered items,
  and continuation lines retain their indentation in source and reading views.
- Keep source list fold controls hidden until the cursor is on their line or
  the control has keyboard focus; revealing controls no longer shifts list text.

## 1.0.0-beta.6 — 2026-11-14

- Add inline internal-link completion with relative paths, label-ready cursor
  placement, arrow/Ctrl-N/Ctrl-P navigation, and touch selection.
- Support mouse back/forward buttons for active-note history.
- Reclaim narrow-pane space with on-demand heading and checklist fold controls;
  refine control spacing, focus visibility, inline expand ellipses, and hover targets.
- Center desktop editing and preview on an 800px text column with balanced padding.
- Align Agenda/Calendar layouts and New task buttons; focus pages rather than
  automatically activating controls, with Enter opening New task in planner views.
- Make the task calendar a single keyboard stop with immediate arrow-key date
  selection and Enter-to-save. Move task type to the bottom with arrow/Space
  navigation and remove the all-day hint.
- Use a symmetrical circular settings gear.

- Default undated tasks to today when editing, and avoid moving the cursor to
  the end of the file when saving an unchanged task.

- Default general New task actions to Scheduled, all day, today, even when
  browsing another date in Agenda or Calendar.

- Open the selected file in a new tab with Shift+Enter in the file picker.

## 1.0.0-beta.5 — 2026-11-11

- Keep source heading action menus visible and tappable in mobile portrait by
  preserving space for both heading controls inside the editor.
- On touch devices, reveal heading controls on the cursor's source heading or a
  tapped preview heading; tap its text again or elsewhere to hide them. Preserve
  hover-based controls for mouse interaction.
- Extend heading hover targets across the controls' gutter, including the gaps
  between buttons, so the controls can be revealed directly from that area.

## 1.0.0-beta.4 — 2026-11-11

- Center explorer folder labels, chevrons, and actions on desktop and mobile.
- Keep the Outline overlay below its pane's tabs at every responsive width.

## 1.0.0-beta.3 — 2026-11-11

- Lower source heading asterisks slightly in native Android to compensate for
  the system monospace font's raised glyph, keeping heading controls in place.

## 1.0.0-beta.2 — 2026-11-11

- Align heading action icons and fold chevrons in source and reading views on mobile.
- Stream WebAssembly compilation and preload frontend modules during demo startup,
  with buffered fallbacks and local startup diagnostics.
- Use supported macOS runners for release builds.

## 1.0.0-beta.1 — 2026-11-11

- Publish the first 1.0 beta with native desktop and Android downloads.
- Fix focused-root ellipsis clicks to expand the clicked fold rather than a
  hidden preceding fold; make reading-view fold ellipses interactive.
- Put OrbitalNote Workspaces first in Settings, use shared searchable dropdowns, and move keyboard
  shortcuts to the bottom.
- Add a disposable WebAssembly demo using the real frontend and Go engine.

- Add per-tab Back/Forward navigation beside the filename. Internal links and
  the file picker continue the current history; planner entries open fresh tabs.
- Sort nested fold snapshots before restoring focused views, preventing a
  CodeMirror range-ordering error when focusing a folded task.
- Synchronize live filter rules, match mode, selected views, and saved-view edits
  and deletions between Agenda and Calendar; retain shared filters across reloads.
- Give Calendar the shared view/filter controls, remove its entry-count subtitle
  and toolbar divider, and place compact range controls beside day navigation.
- Remove the placeholder from the new-task title field.
- Group Agenda's view picker, filters, and search together; use shared searchable
  selectors, roomy mobile controls, and centered task states. Use neutral selection
  fills in Agenda and Calendar segmented controls.
- Reduce the theme picker to six distinct families: retain Workbench and Terminal,
  and rebuild Editorial, Studio, Focus, and Blueprint with individual typography,
  spacing, navigation, and document treatments in light and dark. Migrate retired
  choices while preserving appearance preferences and custom CSS.
- Wrap reading-view date controls in narrow panes and prevent resize feedback
  when switching between source and preview after an appearance change.
- Refine Agenda and Calendar with compact toolbars, readable task titles, overdue
  dates, clearer time ranges, and accessible year navigation.
- Put Agenda day navigation at the far left and Search at the far right, remove
  the entry count, refine the responsive filter panel, and keep task-state sizing
  and alignment stable when switching days.
- Keep calendar controls and day headers visible while scrolling. Busy month days
  open their full day through “more”; narrow calendars retain readable columns.
- Allow touch swipes to scroll day/week calendars, with touch-and-hold for creating,
  moving, and resizing events.
- Restore a single-column task editor with calendar-only date selection,
  an expandable location summary, and plain-language repeat presets/custom intervals.
- Use native time inputs with automatic 30-minute end times, adjustable durations,
  keyboard calendar navigation, and pinned actions on smaller screens. Editing an
  undated task now preserves its lack of a date.

## 0.1.0-preview.27 — 2026-10-26

- Collapse source links to their labels until the cursor enters or selects them.
- Add configurable Cmd/Ctrl+Enter to open the link at the cursor; internal note
  links replace the current tab after saving edits.
- Refresh Android's stale launcher artwork, generate all platform icon variants
  together, and verify icon freshness in CI and release builds.
- Remove desktop tile edges from mobile icons for native launcher masking.

## 0.1.0-preview.26 — 2026-10-25

- Refresh the native Electric sky icon and the README's download/documentation paths.
- Add plain Event dates alongside Scheduled and Deadline, accessible from task
  forms and heading actions, while preserving regular headings and TODO states.
- Rework task dialogs for laptop screens: visible calendar, clearer spacing,
  shared segmented controls, and pinned headers/actions. Dropdowns use top-layer
  overlays with viewport-aware sizing and contained scrolling.
- Keep zoom shortcuts available inside dialogs, including Cmd/Ctrl-plus.
- Add a persistent all-day calendar collapse control and inline clock-status badges.
- Fix focused-view Vim boundaries, final-line deletion and insertion. `o` on a
  folded heading/list inserts after the whole subtree while keeping it folded.
- Refresh checked-list fold bindings when rendered markup is reused after edits.
- Add the global Open files preference for expanded or folded new/restored tabs.

## 0.1.0-preview.25 — 2026-10-20

- Keep the quiet Show whole file control directly after the filename. Focused
  headings now support reading mode and the normal preview interactions while
  showing only their subtree. Protect the root heading's level and expand
  shallower headings to child level when editing inside a focused subtree.

- Add a persistent Prepend / Append toggle below the task parent-heading picker.
  Placement respects the selected nesting level and preserves parent metadata,
  prose, and existing child subtrees.

- Standardize modal selectors on the New task → Org file combobox: type to
  filter, choose from a floating list, and use the same keyboard controls.
  Place the chevron inside the input field and center it vertically. Folder,
  internal-link, priority, and task-parent selectors now share the task-file
  picker's implementation and styling.

## 0.1.0-preview.24 — 2026-10-20

- Replace modal native selects with a shared searchable, keyboard-accessible
  picker styled like the destination preview. Simplify sidebar file menus.
- Render task-title links as clickable labels in agenda and calendar views.
  Follow source links with Cmd-click on macOS or Ctrl-click on Windows/Linux;
  recursive folding uses the same platform-specific modifier.

- Add a searchable Jump to heading picker (Cmd/Ctrl+Shift+O), with parent
  context, line numbers, and folded-target navigation in source and preview.
  Insert link now offers an existing-note dropdown and generates relative paths.

- Polish file management: choose a folder and a name in shared create, copy,
  and rename/move prompts, with automatic `.org` extensions, destination previews,
  and duplicate-name validation. Folder menus offer new notes and subfolders.
  Drag onto an expanded folder's contents to move items into it, with a full-folder
  highlight; empty file-sidebar space targets the workspace root.

- Fix #60: empty heading titles no longer clear the file outline. Display them
  as “Untitled heading” while preserving their source, navigation, and nesting.

- Align bullet/checklist fold controls with their first text line and reveal
  them on hover or keyboard focus in edit and preview modes. Show preview list
  folds with an ellipsis, matching headings.
- Cmd-click (macOS) or Ctrl-click (Windows/Linux) a heading or list fold arrow to
  recursively fold/unfold its nested headings, bullet lists, and checklists.

## 0.1.0-preview.23 — 2026-10-18

- Add a self-hosted server URL selector to workspace settings, retaining the hosted service
  as the default and keeping credentials tied to their saved server origin.
- Pair this client with the separately licensed OrbitalNote Workspaces daemon
  0.1.0-preview.1: SQLite metadata, local encrypted storage, and no subscription
  requirement for self-hosted accounts.
- Verify native macOS sign-in, Keychain persistence, bidirectional sync, restart,
  and disconnect; gate client release publication on tests against the published
  daemon binary.

## 0.1.0-preview.22 — 2026-10-10

- Link Android workspaces through the system folder picker, retain access across
  restarts, edit original files, and reconcile external changes while foregrounded
  and on resume. Keep the private notebook available alongside linked folders.
- Integrate linked folders with optional encrypted sync, pausing on provider
  errors, and retain exportable recovery copies for interrupted provider writes.
- Move shared settings to the hidden root file `.orbitalnote.org`, migrating
  existing `OrbitalNote-settings.org` with revision-checked copy/removal.
- Verify linked-folder operations on the Android emulator; physical-device and
  third-party-provider acceptance checks remain pending.

## 0.1.0-preview.21 — 2026-10-09

- Fold nested bullet lists and checklists in source and reading views.
- Merge macOS tabs into the draggable native title area by default, with a
  setting for a separate title bar.
- Put Fold all and Unfold all first in file actions; fix Vim `O` inserting above
  a folded subtree and add Ctrl+W followed by h/j/k/l for directional split focus.
- Add heading-focused editor tabs sharing the original file's edits and saves,
  with protected surrounding text and a Show whole file action.
- Keep Agenda/Calendar visible when opening a task in an existing split, creating
  a new tab in another pane even for a file that has not been opened yet.
- Respect the 12/24-hour setting in running-clock labels, prevent selection of
  calendar event text, and disable mobile pinch magnification of the UI.
- Remember task destinations and parent headings per workspace; offer top-level
  insertion at either the beginning or end of a file.

## 0.1.0-preview.20 — 2026-10-05

- Indent nested reading sections by default without vertical guides, with a
  flat-hierarchy setting and an option to hide the editor footer.
- Display projected repeating occurrences in Calendar and Agenda without
  creating duplicate source tasks or completion history.
- Add a searchable, open/recent-first file picker and parent-heading selector
  to New task; insert child tasks after the parent's own text and metadata.
- Add opt-in sharing of calendar colors/time format, theme/appearance, and
  editor-display preferences through a versioned workspace settings note.
- Refresh website and README app screenshots with the left app ribbon visible.

- Remove whole-document heading scans and repeated DOM searches from Vim motions;
  coalesce cursor-status updates and use indexed source positions.
- Re-tokenize only the edited prose line for ordinary single-line changes;
  keep full rebuilding for structural edits and block/drawer contexts.
- Defer hidden reading-view rendering, reuse unchanged outlines, and avoid
  rebuilding tab layout on every character.

- Open the same file in multiple tabs or split views with a shared buffer and
  independent reading modes, selections, folds, and scroll positions.
- Add New task as the first document insertion-menu action, inserting a task at
  the cursor with the existing task form.
- Align the extended date and pencil control across the top of minimal Agenda.

## 0.1.0-preview.19 — 2026-10-04

- Remove the blue tint from Workbench's light-mode backgrounds and text,
  using neutral whites and grays while retaining blue accents.

## 0.1.0-preview.18 — 2026-10-03

- Add Calendar-style previous day / Today / next day navigation to Agenda.
  Show the selected date in the heading and use it for new tasks.
- Insert new completion and clock logbooks after planning/properties metadata,
  before paragraph text, preserving body content and line endings.

## 0.1.0-preview.17 — 2026-10-03

- Add Default, Terminal, and Editorial screenshots showing rich Org notes and
  local graphs, with documentation for custom CSS themes.
- Make the calendar current-time line and dot consistently red.

- Make Vim linewise deletion include folded heading subtrees, paste after folded
  destinations, preserve moved heading folds, and keep the normal cursor before
  the fold ellipsis.
- Include folded subtrees in visual-line cut/copy, and constrain selection
  highlights to the centered editor column instead of the full pane margins.

- Preserve .org destinations in rendered internal links instead of rewriting
  them to .html export paths.

- Create calendar blocks from the highlighted half-hour cells, avoiding a shifted
  start when clicking or dragging in the lower half of a slot.

- Align Vim command/search prompt prefixes with their input text.

- Keep collapsed preview Properties compact beside planning metadata; show the
  bordered card only when expanded.

- Add a clickable Local graph at the bottom of the right sidebar, showing
  incoming links, outgoing links, and notes linked both ways. Include the
  Connected sample vault for exploring the graph.
- Align Outline disclosure arrows using consistent geometry and explicitly hide
  collapsed descendants to prevent stale blank layout space.

- Apply the shared 12/24-hour time preference to Agenda as well as Calendar.

- Focus New task when activating normal Agenda/Calendar so Enter opens task
  creation immediately. Minimal Agenda uses a neutral book/pencil toggle and
  hides and disables New task; the preview pencil also stays neutral. The shared
  editor/source toggle shortcut also switches Agenda reading mode.

- Keep metadata folds closed during cursor navigation; include them in Fold all /
  Unfold all. Add a configurable Toggle editor / source command (Cmd/Ctrl+E).

- Make nested headings and TODOs clearer in rendered preview with child-section
  indentation and subtle hierarchy guides, including in monospace mode.

- Restyle Terminal with Base16 Default-inspired neutral surfaces and muted syntax
  accents, with a coordinated light palette.

- Remove the remaining source metadata fold-label margin and let current-line
  fold commands target drawers/history instead of their enclosing heading.

## 0.1.0-preview.16 — 2026-10-03

- Add Aurora, Ember, and Iris themes, and matching light/dark palettes for every
  theme with an independent System/Light/Dark appearance setting.
- Give Agenda filters a clear header, spaced active-filter chips, and a separate
  Clear filters action inside the popup.

- Align Agenda state labels, task text, and continuous tag-color bars across rows.
- Show rendered Mermaid and LaTeX blocks without a Source disclosure in preview.

- Batch Fold all/Unfold all in rendered mode and cache folded metadata labels to
  avoid repeated full-document work on large notes.

- Make Vim `j`/`k` counts match relative source-line numbers across folded text;
  `gj`/`gk` retain visible-row movement.

- Collapse Properties, Logbook, custom drawers, and repeat/clock history in source
  mode, with Properties expansion shared with rendered preview.

- Use the Systems notebook screenshot for the website hero and repository README,
  with matching worker-capacity, LaTeX, Mermaid, and instrumentation examples.

- Synchronize heading folds and reading position between source and preview,
  retaining nested folds and the editor cursor on round trips. Add Fold all /
  Unfold all to file actions and half-pane trailing space below both views.

- Expand Vi mode with composed counts and motions, text objects, linewise visual
  selections, dot-repeat, character finds, paragraph and bracket navigation,
  Org folding commands, and session-local record/replay macros.
- Add a bottom find/replace bar with regex capture replacements, match counts,
  case/word options, and selection-scoped replacement. Preserve untouched mixed
  line endings across multi-range editor transactions.

- Open the task editor from rendered Scheduled and Deadline dates. Keep legacy
  repeat-state history and LOGBOOK entries inside the collapsible Properties
  table, alongside regular Org properties.

- Refine reading mode with consistent sans-serif typography, balanced headings
  and spacing, compact task badges, quieter planning metadata, lighter tables,
  and coordinated code, quote, property, and checklist styling in light and dark.

## 0.1.0-preview.15 — 2026-10-03

- Adopt Quantum Confident (outline study 04) across app, Android/iOS,
  website/account, repository banner, and social artwork. Reduce Android adaptive
  foreground size by 20% to give the note and orbit more room inside launcher masks.
- Keep completed repeater occurrences on their original scheduled/deadline dates
  and time ranges, recording those separately from the actual completion time.
  Older logs without occurrence dates remain in the note rather than appearing
  on misleading calendar dates.
- Default undated task dialogs to today while retaining existing task dates and
  the explicit No date option.
- Keep nested Outline fold selections attached to their headings when edits shift
  line numbers or add headings elsewhere in the document.
- Restore keyboard focus and the retained selection when activating document tabs;
  reading view and built-in views also receive a keyboard-navigation target.
- Match editor line-number gutters to the app theme.
- Remove extra space around split dividers while retaining their drag hit area.
- Remove calendar clock/completion action buttons, retaining running-clock display.
- Align timed event edges with their time blocks and the hour grid.
- Use the website's actual four-pane workspace screenshot at the top of the
  public README, replacing the promotional banner.

## 0.1.0-preview.14 — 2026-10-01

- Update Outline, Agenda, and Calendar incrementally, preserving stable elements
  and scroll positions rather than clearing panels during refreshes.
- Highlight jump destinations temporarily in yellow and unfold only the ancestors
  needed to reveal a target heading. Improve first-column heading caret geometry.
- Preserve scroll when checking preview checkboxes and resizing calendar entries.
- Use a clock/pause icon for clock-out and indicate running clocks in source,
  preview, and calendar entries.
- Default Calendar to 12-hour time, with a persistent 24-hour setting. Add a
  current-time line and direct clock/completion controls on calendar entries.
- Keep active filter chips inside the + Filter popup.
- Preserve tab-strip DOM, skip redundant editor measurements, and coalesce drag
  feedback to animation frames for smoother tab movement and splitting.

## 0.1.0-preview.13 — 2026-09-30

- Folded-heading ellipses inherit the heading's text styling with no background,
  border, or pill, including hover states.
- The expanded mobile file sidebar follows the actual themed tab-bar height,
  eliminating the gap caused by the old fixed 40px offset.
- Monospace mode now uses normal-sized text throughout notes, including headings,
  in both source and preview. Turning it off restores themed heading sizes.

## 0.1.0-preview.12 — 2026-09-30

- Guided File metadata dialog for title, file tags, category, author, description,
  and custom drawer properties. Available in the sidebar, file menu, and command
  palette, with a configurable Cmd/Ctrl+Alt+M shortcut.
- Collapse/Expand all stays at the right of the sticky Outline header; headings
  without children retain a right-facing chevron.

- Agenda rows include a direct Edit task button.
- Keep native insert-mode caret geometry beside heading text rather than the
  margin controls. Preserve the pane's top border while painting the active-tab
  gap with the pane background to reduce fractional-scale seams.
- Group matching clock/edit icons at the right of agenda rows and extend the
  row divider beneath both controls.

- Subtle, theme-colored ellipses indicate folded source and preview headings.
- Fix Vi movement at an empty first line and keep its cursor beside heading text,
  rather than over the heading action menu.
- Show completed tasks and recorded repeater completions in agenda views by
  default; explicit task-state filters still apply to agenda and calendar views.
- Remove the mobile file sidebar's top gap.
- Keep weekday headers and all-day events pinned together in day/week Calendar.
  Highlight today's header rather than the entire day column/cell.
- Revalidated absolute/relative line numbers and persisted monospace settings
  without changing heading sizes.

## 0.1.0-preview.11 — 2026-09-29

- Agenda minimal mode uses an aligned book icon beside New task. Running clocks
  use centered text; the calendar status has vertical padding.
- Tab baselines have an actual gap beneath the active tab at fractional zoom.
  The outline sidebar connects directly to the tab bar.
- Preview checkboxes align with the first text line. Enter continues ordinary
  bullets and numbered lists as well as checklists.
- Vi Ctrl+E/Y scroll by lines, keeping the cursor visible; Ctrl+D/U move the cursor
  and viewport together by half a page.
- Add, edit, and remove file-level Org properties from the right sidebar.
  Backlinks are removed from the sidebar.
- Day/week Calendar supports drag-to-create time ranges, event movement,
  start/end resizing, and conversion between all-day and timed events. Changes
  update Org timestamps, preserving planning type and repeater metadata.
- Weekday headers and all-day events pin together flush beneath the tab bar.

## 0.1.0-preview.10 — 2026-09-29

- Inactive tabs are inert and relinquish editor focus; delayed edits cannot focus
  a hidden editor. File-tree children are visibly indented.
- Minimal agenda view retains its filters. Calendar can select saved agenda views.
- Thin split dividers, mobile fold-control spacing, sidebar top spacing, and a
  configurable Hide app ribbon command (the ribbon stays visible with Files open).
- Absolute/relative line numbers and monospace text settings, preserving heading sizes.
- Ctrl+N/P navigation in command/file pickers and action menus; picker backdrop
  dismissal; action menus open without selecting the first item.
- Foldable outline sections with collapse/expand all. Cursor movement skips folds.
- Vi Ctrl+D/U scroll the viewport; R/r replaces a character or selection.
- Clickable checklist markers in source and reading views, with automatic list
  continuation/indentation on Enter.
- Clock in/out from the agenda or heading actions. Standard Org LOGBOOK records,
  an agenda Clocked section, and status in note/calendar toolbars.
- Completion writes CLOSED; reopening clears it. Repeating tasks advance using
  +, ++, or .+ intervals and record completed occurrences in LOGBOOK for the calendar.
- Editable repeaters in task dialogs, highlighted current calendar day, and
  deadline dragging in month and day/week views.
- Android adaptive launcher icon with a full-bleed background, separate logo
  layer, and opaque legacy icons to avoid launcher-added white surrounds.
- Active-tab seam remains connected at fractional zoom levels.

See [interaction update](docs/interaction-update.md) for validation and scope.

## 0.1.0-preview.9 — 2026-09-28

### Added
- Heading kebab menus for task editing/toggling, tags, properties, priority,
  planning, folding, and outline actions, with configurable palette commands.
- Insert/format controls and offline Mermaid/KaTeX rendering in reading view.
- Click-built compound agenda filters and named, workspace-local saved views.
- Resizable sidebars, tab insertion markers, and file/folder action menus.
- Ten workflow-based themes, standalone CSS samples, and a documented theme format.
- A showcase Org vault with images, diagrams, math, tasks, and metadata.
- Community Discussions, issue/PR templates, conduct and contribution guidance,
  and a public project board recording the development history.

### Changed
- Pending/completed task labels are directly clickable and colored red/green.
- Heading fold controls float outside text flow; removed boxed fold ellipses.
- Time selection uses native inputs and presets. Enter saves dialog inputs.
- Active tabs connect visually to the note; week headers align with day columns.
- Filename and content search use distinct icons and labels.
- Ion Blue replaces the original flat Open notebook color treatment.
- Release export keeps README direct-download links aligned with the release.

### Scope
Rich rendering preserves Org source. Local image files are supported, but
attachment sync, full LaTeX compilation, Babel execution, and physical iPhone
distribution remain outside this preview. Saved views/themes are device-local.

See [release notes](docs/release-notes.md) for downloads and platform details.

## 0.1.0-preview.8

- Heading/subtree folding in editing and reading views, with palette commands.
- Configurable application shortcuts, conflict detection, and saved bindings.
- Defaults: Cmd/Ctrl+, Settings; Cmd/Ctrl+P Run command; Cmd/Ctrl+O Find file.
- Reading/edit controls stay left of the expanded right sidebar.
