import { call, chooseWorkspace, recentWorkspaces, native, onClose, onCloseTab, quit, openExternal, centerWindowControls, setNativeTheme, zoomNative } from './api.js';
import { propertyLabel } from './property-label.js';
import { createShortcuts } from './shortcuts.js';
import { setupRibbon } from './ribbon.js';
import { createActionHistory } from './action-history.js';
import { setupAppearance, resizeSidebar } from './appearance.js';
import { createAgendaQuery } from './agenda-query.js';
document.addEventListener('appearance-change', () => {
  const previews = [...document.querySelectorAll('.ui-preview')].filter(p => p.querySelector('.src-mermaid'));
  if (previews.length) import('./vendor/rich.js').then(module => Promise.all(previews.map(p => module.renderRichPreview(p)))).catch(fail);
});
import { attachVi } from './vi.js';
import { createDocumentView } from './document-view.js';
import { escapeHTML as esc, command, replaceSelection, updateRaw, updateRawChanges } from './editor.js';
import { icon, mountIcons } from './icons.js';
import { TabLayout } from './tab-layout.js';
import { createEditor, dailyNoteTarget } from './vendor/editor.js';
import { taskDialog } from './task-dialog.js';
import { taskInsertion } from './task-destination.js';
import { defaultTagColor, tagInk, tagPalette, tagVariable } from './tag-colors.js';
import { projectOccurrences } from './recurrence.js';
import { setupWorkspaceSettings, isSettingsFile } from './workspace-settings.js';
import { timeGrid, bindCalendarGestures, formatTime, formatTimeRange, calendarEventHTML, calendarEventLabel, updateNowLine } from './calendar.js';
import { patchHTML } from './dom.js';
import { reconcileOutline } from './outline.js';
import { mountSelectPickers } from './select-picker.js';
import { noteFragment, taskTitleHTML } from './task-links.js';
import { primaryModifier } from './platform.js';
import { localNeighbors, localGraphHTML } from './local-graph.js';
import { setupSyncSettings } from './sync.js';

document.documentElement.classList.toggle('native-android', !!window.OrbitalNoteAndroid);

for (const event of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(event, () => {
  document.querySelectorAll('.preview-jump-highlight').forEach(el => el.classList.remove('preview-jump-highlight'));
}, { passive: true });

let activeSurface = null, source = null, vi = null;
let documentSerial = 0;
const pageNames = { agenda: 'Agenda', calendar: 'Calendar', search: 'Search', tags: 'Tags', settings: 'Settings', welcome: 'Workspace' };
const pages = new Map(Object.keys(pageNames).map(id => [id, document.getElementById(id)]));
setupSyncSettings(pages.get('settings'));
const $ = id => activeSurface?.uiElements?.get(id) || document.getElementById(id) || pages.get(id) || [...pages.values()].map(page => page.querySelector(`#${id}`)).find(Boolean);
const documentTemplate = $('document');
documentTemplate.remove();
let restoringLayout = true;
const layout = new TabLayout($('tab-layout'), {
  activate: activateTab,
  close: id => run(() => id.startsWith('copy:') ? closeDuplicate(id) : id.startsWith('file:') ? closeTab(id.slice(5)) : closeViewTab(id))(),
  changed: saved => { if (!restoringLayout && workspace.key) localStorage.setItem('org-layout-' + workspace.key, JSON.stringify({ ...saved, modes: Object.fromEntries([...tabs].map(([path, t]) => [path, t.mode])), copies: [...duplicateViews].map(([id, t]) => ({ id, path: t.path, mode: t.mode, focusHeading: t.surface.querySelector('[data-ui="source"]').getFocusedHeading() })) })); },
});
let splitPrefix = false, splitPrefixTimer;
document.addEventListener('keydown', e => {
  if (splitPrefix) {
    splitPrefix = false; clearTimeout(splitPrefixTimer);
    if (['h', 'j', 'k', 'l'].includes(e.key.toLowerCase()) && !e.metaKey && !e.altKey) {
      e.preventDefault(); e.stopImmediatePropagation(); layout.focusDirection(e.key.toLowerCase()); return;
    }
  }
  if (e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'w' && !e.target.closest('dialog, input, textarea') && e.target.dataset.viMode !== 'insert') {
    e.preventDefault(); e.stopImmediatePropagation(); splitPrefix = true;
    splitPrefixTimer = setTimeout(() => { splitPrefix = false; }, 1500);
  }
}, true);
let workspace = { id: 0, version: 0, files: [] };
const tabs = new Map();
const duplicateViews = new Map();
let activeDocumentID = '';
const documentForSurface = surface => duplicateViews.get(surface.dataset.viewId) || tabs.get(surface.dataset.path);
const documentViews = path => [tabs.get(path), ...[...duplicateViews.values()].filter(t => t.surface.dataset.path === path)].filter(Boolean);
const liveDocument = (path, t) => tabs.get(path) === t || duplicateViews.get(t?.viewID) === t && t.surface.dataset.path === path;
function syncDocumentViews(path, origin) {
  for (const t of documentViews(path)) {
    if (!t.surface || t.surface === origin) continue;
    t.surface.querySelector('[data-ui="source"]').syncValue(t.buffer);
    updateStatus(t);
  }
}
function renderDocumentViews(path) {
  syncDocumentViews(path);
  for (const t of documentViews(path)) if (t.surface) { setPreview(t, t.html); hydrateImages(t); renderContext(t, t.surface); updateStatus(t); }
}
function duplicateDocument(path = active, edge, restored) {
  const original = current()?.surface.dataset.path === path ? current() : tabs.get(path);
  if (!original) return;
  const id = restored?.id || 'copy:' + (crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join(''));
  const t = { viewID: id, mode: workspace.folderRole === 'viewer' ? 'preview' : restored?.mode || original.mode, position: original.surface.querySelector('[data-ui="source"]').selectionStart, scroll: original.surface.querySelector('[data-ui="source"]').scrollTop };
  const filePath = path;
  Object.defineProperty(t, 'path', { get: () => t.surface?.dataset.path || filePath });
  for (const key of ['source', 'raw', 'buffer', 'saved', 'eol', 'revision', 'html', 'headings', 'links', 'outlineSource', 'properties', 'metadata', 'conflict', 'saving', 'saveError']) {
    Object.defineProperty(t, key, { get: () => tabs.get(t.path)?.[key], set: value => { const doc = tabs.get(t.path); if (doc) doc[key] = value; } });
  }
  duplicateViews.set(id, t); createDocumentSurface(path, t); renderDocument(t);
  if (!restored) {
    t.surface.querySelector('[data-ui="source"]').setFoldRanges(original.surface.querySelector('[data-ui="source"]').getFoldRanges());
    t.documentView.syncFolds();
  }
  if (restored?.focusHeading) {
    const heading = t.surface.querySelector('[data-ui="source"]').findHeading(restored.focusHeading);
    if (heading) isolateHeading(t, heading);
  }
  const group = layout.focusedGroup().id;
  layout.open(id, { title: path.split('/').pop().replace(/\.org$/i, ''), icon: 'file', dirty: dirty(t), element: t.surface }, !restored);
  if (edge) layout.move(id, group, edge);
  return t;
}
function closeDuplicate(id) {
  const t = duplicateViews.get(id); if (!t) return;
  disposeDocument(t); duplicateViews.delete(id); layout.remove(id);
}
function focusHeading() {
  const heading = source?.focusHeadingRange(); if (!heading) return;
  const nextMode = mode;
  const t = duplicateDocument(active); if (!t) return;
  isolateHeading(t, heading);
  setMode(nextMode); renderTabs(); if (nextMode === 'edit') source.focus();
}
function isolateHeading(t, heading) {
  const editor = t.surface.querySelector('[data-ui="source"]');
  t.focusTitle = heading.title || 'Untitled heading';
  editor.setFocusRange({ from: heading.start, to: heading.to });
  const exit = document.createElement('button'); exit.type = 'button'; exit.className = 'focus-exit'; exit.textContent = 'Show whole file';
  exit.addEventListener('click', () => { editor.setFocusRange(null); delete t.focusTitle; exit.remove(); t.documentView.syncFolds(); updateMode(t); renderTabs(); });
  t.surface.querySelector('[data-ui="document-name"]').after(exit);
  t.documentView.syncFolds();
  updateMode(t);
}
const pendingSaves = new Map();
let active = '', view = 'agenda', mode = 'edit', entries = [], tags = [], agendaFilter = 'today';
let agendaDate = '';
let baseEntries = [], occurrenceRange = '';
const entryIndices = new WeakMap();
const agendaRepeatUndo = new Map();
const editorRepeatUndo = new WeakMap();
let actionHistory = createActionHistory();
function checkActionTarget(id, path) {
  if (workspace.id !== id || workspace.folderRole === 'viewer') throw new Error('Workspace is no longer editable.');
  if (dirty(tabs.get(path)) || tabs.get(path)?.saving) throw new Error(`Wait for edits to ${path} to save first.`);
}
function saveAction(label, id, path, note, source) {
  return actionHistory.perform(label, async record => {
    checkActionTarget(id, path);
    const saved = await call('Save', { id, path, revision: note?.revision || '', source });
    record(path, note, saved);
    return saved;
  });
}
async function replayAction(direction) {
  if (view === 'document' && mode === 'edit') return source?.[direction]();
  const id = workspace.id;
  try {
    const label = await actionHistory.replay(direction, async (path, from, to) => {
      checkActionTarget(id, path);
      if (to) await call('Save', { id, path, revision: from?.revision || '', source: to.source });
      else {
        await call('Remove', { id, path, revision: from.revision });
        discardRemovedTab(path);
      }
    });
    notify(label ? `${direction === 'undo' ? 'Undid' : 'Redid'}: ${label}.` : `Nothing to ${direction}.`);
  } finally { await refresh(); }
}
function updateOccurrences() {
  const end = new Date(); end.setDate(end.getDate() + 90);
  const calendarEnd = new Date(calendarDate.getFullYear() + 1, 0, 7, 12);
  const calendarStart = [today(), dateKey(new Date(calendarDate.getFullYear(), 0, 1, 12))].sort().at(-1);
  const ranges = [[today(), dateKey(end)], [calendarStart, dateKey(calendarEnd)]];
  if (agendaDate && agendaDate >= today()) ranges.push([agendaDate, agendaDate]);
  const range = JSON.stringify(ranges);
  if (range === occurrenceRange) return false;
  occurrenceRange = range;
  const projected = new Map();
  for (const [from, through] of ranges) for (const entry of projectOccurrences(baseEntries, from, through)) if (entry.projected) {
    projected.set(JSON.stringify([entry.path, entry.line, entry.stamp.kind, entry.stamp.date, entry.stamp.time]), entry);
  }
  entries = [...baseEntries, ...projected.values()].sort((a,b) => (a.stamp.date || '').localeCompare(b.stamp.date || '') || (a.stamp.time || '').localeCompare(b.stamp.time || ''));
  entries.forEach((entry, index) => entryIndices.set(entry, index));
  return true;
}
let calendarMode = 'month', calendarDate = new Date(), openSequence = 0;
let refreshing = false, searchTimer, noticeTimer, searchSequence = 0, paletteItems = [], paletteSelection = 0, paletteKind = 'commands';
const recent = [];
const narrowLayout = matchMedia('(max-width: 640px), (pointer: coarse) and (orientation: landscape) and (max-height: 480px)');
// Keep pinch gestures from magnifying the application chrome in mobile WebKit.
document.addEventListener('gesturestart', e => { if (navigator.maxTouchPoints > 0) e.preventDefault(); }, { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
const macPlatform = /Mac/.test(navigator.platform);
// iPadOS can report a desktop Mac platform and user agent.
const mobile = window.OrbitalNoteAndroid || /Android|iPhone|iPad|iPod/.test(navigator.userAgent)
  || (macPlatform && (navigator.maxTouchPoints || matchMedia('(pointer: coarse)').matches));
const nativeDesktop = native && !mobile;
const macWindow = nativeDesktop && macPlatform;
document.documentElement.classList.toggle('native-desktop', nativeDesktop);
document.documentElement.dataset.macWindow = String(macWindow);
if (macWindow) {
  const dragBar = document.createElement('div');
  dragBar.className = 'native-drag-bar'; dragBar.setAttribute('aria-hidden', 'true');
  document.body.prepend(dragBar);
  const alignControls = () => centerWindowControls(dragBar.getBoundingClientRect().height).catch(fail);
  new ResizeObserver(alignControls).observe(dragBar);
  window.addEventListener('resize', alignControls);
}
const mergedTitlebar = document.getElementById('merged-titlebar');
mergedTitlebar.checked = localStorage.getItem('orbitalnote-merged-titlebar') !== 'false';
document.getElementById('titlebar-setting').hidden = !macWindow;
function applyTitlebar() {
  document.documentElement.dataset.mergedTitlebar = String(macWindow && mergedTitlebar.checked);
  layout.position();
}
mergedTitlebar.addEventListener('change', () => { localStorage.setItem('orbitalnote-merged-titlebar', String(mergedTitlebar.checked)); applyTitlebar(); });
applyTitlebar();
let leftOpen = localStorage.getItem('org-left-sidebar') !== 'closed';
let rightOpen = localStorage.getItem('org-right-sidebar') !== 'closed';
let mobileLeftOpen = false, mobileRightOpen = false;
mountIcons();
for (const input of document.querySelectorAll('input, textarea')) {
  input.spellcheck = false; input.setAttribute('autocorrect', 'off'); input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocomplete', 'off');
}
const current = () => view === 'document' ? duplicateViews.get(activeDocumentID) || tabs.get(active) : undefined;
const dirty = t => t && t.buffer !== t.saved;
const dateKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => dateKey(new Date());
// Dates arriving from Go are validated civil dates. Construct at local noon for
// calendar navigation, never Date.parse(YYYY-MM-DD), which would imply UTC.
const civil = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const dateLabel = key => civil(key).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const empty = (title, text = '') => `<div class="empty"><strong>${esc(title)}</strong>${esc(text)}</div>`;
function notify(message, kind = 'info') {
  clearTimeout(noticeTimer);
  $('notice').textContent = String(message); $('notice').dataset.kind = kind; $('notice').hidden = !message;
  if (message && kind === 'info') noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 4000);
}
function fail(error) { console.error(error); notify(error.message || String(error), 'error'); }
function run(fn) { return (...args) => { try { return Promise.resolve(fn(...args)).catch(fail); } catch (error) { fail(error); } }; }
function listen(id, event, fn) { $(id).addEventListener(event, run(fn)); }

function updateSidebars() {
  const left = narrowLayout.matches ? mobileLeftOpen : leftOpen;
  const right = view === 'document' && (narrowLayout.matches ? mobileRightOpen : rightOpen);
  $('sidebar').hidden = !left;
  $('ribbon').hidden = !left && localStorage.getItem('orbitalnote-hide-ribbon') === 'true';
  if ($('context')) $('context').hidden = !right;
  $('panel-scrim').hidden = !narrowLayout.matches || (!left && !right);
  for (const [id, expanded, side] of [['menu', left, 'left'], ['context-toggle', right, 'right']]) {
    const button = $(id);
    const label = `${expanded ? 'Hide' : 'Show'} ${side} sidebar`;
    button.setAttribute('aria-expanded', String(expanded));
    button.setAttribute('aria-label', label);
    button.title = label;
  }
  $('context-toggle').disabled = view !== 'document';
  if (view !== 'document') $('context-toggle').title = 'Open a note to show the right sidebar';
  if (!left && $('sidebar').contains(document.activeElement)) $('menu').focus();
  if (!right && $('context')?.contains(document.activeElement)) $('context-toggle').focus();
}
function toggleSidebar(side) {
  if (side === 'right' && view !== 'document') return;
  if (narrowLayout.matches) {
    if (side === 'left') { mobileLeftOpen = !mobileLeftOpen; mobileRightOpen = false; }
    else { mobileRightOpen = !mobileRightOpen; mobileLeftOpen = false; }
  } else if (side === 'left') {
    leftOpen = !leftOpen; localStorage.setItem('org-left-sidebar', leftOpen ? 'open' : 'closed');
  } else {
    rightOpen = !rightOpen; localStorage.setItem('org-right-sidebar', rightOpen ? 'open' : 'closed');
  }
  updateSidebars();
}
function closeMobileSidebars() { mobileLeftOpen = false; mobileRightOpen = false; updateSidebars(); }
narrowLayout.addEventListener('change', closeMobileSidebars);

async function dialog(title, body, action = 'Continue') {
  const modal = $('modal');
  if (modal.open) return null;
  $('modal-title').textContent = title; $('modal-body').innerHTML = body; $('modal-submit').textContent = action;
  const disposePickers = mountSelectPickers($('modal-body'));
  for (const input of $('modal-body').querySelectorAll('input, textarea')) { input.spellcheck = false; input.setAttribute('autocorrect', 'off'); input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocomplete', 'off'); }
  modal.returnValue = ''; modal.showModal();
  const input = [...modal.querySelectorAll('input')].find(el => el.getClientRects().length); if (input) { input.focus(); input.select(); }
  return new Promise(resolve => modal.addEventListener('close', () => {
    disposePickers();
    resolve(modal.returnValue === 'ok' ? new FormData($('modal-form')) : null);
  }, { once: true }));
}
$('modal').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing || e.shiftKey || e.target.matches('textarea, select, button, summary')) return;
  e.preventDefault(); $('modal-form').requestSubmit($('modal-submit'));
});
async function askText(title, label, value = '', action = 'Continue') {
  const data = await dialog(title, `<label>${esc(label)}<input name="value" required value="${esc(value)}"></label>`, action);
  return data?.get('value').trim() || null;
}
async function confirm(title, message, action) { return !!await dialog(title, `<p>${esc(message)}</p>`, action); }

function tabFrom(note, previous = {}) {
  const eol = note.source.includes('\r\n') && !note.source.replaceAll('\r\n', '').includes('\n') ? '\r\n' : '\n';
  const normalized = note.source.replace(/\r\n?/g, '\n');
  return { ...previous, ...note, raw: note.source, buffer: normalized, saved: normalized, eol, position: previous.position || 0, scroll: previous.scroll || 0, mode: workspace.folderRole === 'viewer' ? 'preview' : previous.mode || 'edit', surface: previous.surface, vi: previous.vi, documentView: previous.documentView, conflict: false, saving: false };
}
function rememberPosition() { const t = current(); if (t && view === 'document') { t.position = source.selectionStart; t.scroll = source.scrollTop; } }
function renderTabs() {
  for (const [path, t] of tabs) {
    if (!t.surface) createDocumentSurface(path, t);
    const descriptor = { title: path.split('/').pop().replace(/\.org$/i, ''), icon: 'file', dirty: dirty(t), element: t.surface };
    const old = t.surface.dataset.path;
    if (old !== path) {
      layout.rename('file:' + old, 'file:' + path, descriptor);
      for (const copy of duplicateViews.values()) if (copy.path === old) copy.surface.dataset.path = path;
      if (activeDocumentID === 'file:' + old) activeDocumentID = 'file:' + path;
    }
    t.surface.dataset.path = path;
    t.surface.dataset.viewId = 'file:' + path;
    if (layout.tabs.has('file:' + path)) layout.tabs.set('file:' + path, descriptor);
    else layout.open('file:' + path, descriptor, false);
  }
  for (const [id, t] of duplicateViews) layout.tabs.set(id, { title: t.focusTitle ? 'Focus: ' + t.focusTitle : t.surface.dataset.path.split('/').pop().replace(/\.org$/i, ''), icon: 'file', dirty: dirty(t), element: t.surface });
  for (const id of [...layout.tabs.keys()]) if (id.startsWith('file:') && !tabs.has(id.slice(5))) layout.remove(id);
  layout.render(); layout.changed();
  for (const t of [...tabs.values(), ...duplicateViews.values()]) updateStatus(t);
}
function createDocumentSurface(path, t) {
  t.navigation ||= { entries: [{ path }], index: 0 };
  const surface = documentTemplate.cloneNode(true);
  for (const el of [surface, ...surface.querySelectorAll('[id]')]) {
    el.dataset.ui = el.id; el.classList.add('ui-' + el.id); el.removeAttribute('id');
  }
  surface.dataset.path = path;
  surface.uiElements = new Map([...surface.querySelectorAll('[data-ui]')].map(el => [el.dataset.ui, el]));
  surface.dataset.viewId = t.viewID || 'file:' + path;
  surface.dataset.previewPrefix = `note-${++documentSerial}-`;
  const find = id => surface.uiElements.get(id);
  const editor = createEditor(surface.querySelector('.source-pane'), () => ({
    path: surface.dataset.path,
    files: workspace.files.filter(file => !file.directory && !isSettingsFile(file.path)).map(file => file.path),
  }));
  surface.uiElements.set('source', editor); surface.uiElements.set('document', surface);
  t.documentView = createDocumentView(surface, editor);
  editor.setLineNumbers($('line-numbers').value);
  t.surface = surface; t.vi = attachVi(editor, find('vi-state'));
  t.initialFoldState = $('initial-fold-state').value;
  t.vi.setEnabled($('vi-mode').checked);
  const focused = fn => run(e => { activateTab(surface.dataset.viewId); return fn(e); });
  const bind = (id, event, fn) => find(id).addEventListener(event, focused(fn));
  bind('preview-toggle', 'click', () => setMode(mode === 'edit' ? 'preview' : 'edit'));
  bind('note-properties', 'click', () => editNoteField());
  const editTitle = () => editNoteField('TITLE', true);
  bind('edit-file-title', 'click', editTitle);
  bind('note-back', 'click', () => navigateHistory(-1));
  bind('note-forward', 'click', () => navigateHistory(1));
  bind('save', 'click', save); bind('save-copy', 'click', saveCopy); bind('file-actions', 'click', fileActions);
  bind('insert-content', 'click', e => showActionMenu(e.currentTarget, 'Insert and format', [['New task…', newTaskAtCursor], ...insertionActions.map(([id, label]) => [label, () => insertContent(id)])]));
  bind('reload-file', 'click', async () => {
    const path = active, t = current(), id = workspace.id;
    if (!await confirm('Reload from disk?', 'Your unsaved buffer will be discarded. Save a copy first to keep both versions.', 'Reload')) return;
    const note = await call('Read', { id, path });
    if (workspace.id !== id || !liveDocument(path, t)) return;
    tabs.set(path, tabFrom(note, tabs.get(path))); renderDocumentViews(path); if (active === path && view === 'document') showDocument(); renderTabs();
  });
  bind('context-close', 'click', () => { toggleSidebar('right'); $('context-toggle').focus(); });
  bind('outline-toggle-all', 'click', () => {
    const groups = [...find('outline').querySelectorAll('details')], open = !groups.some(d => d.open);
    groups.forEach(d => { d.open = open; }); find('outline-toggle-all').textContent = open ? 'Collapse all' : 'Expand all';
  });
  resizeSidebar(find('context'), 'right');
  // Each note retains its outline state; only the focused note mounts a sidebar.
  find('context').remove();
  editor.addEventListener('editor-input', event => {
    const t = tabs.get(surface.dataset.path); if (!t) return;
    const change = event.detail;
    const after = change?.after ?? editor.value;
    const wasDirty = dirty(t);
    t.raw = change?.before === t.buffer ? updateRawChanges(t.raw, change.changes, t.eol) : updateRaw(t.raw, t.buffer, after, t.eol); t.buffer = after;
    syncDocumentViews(surface.dataset.path, surface);
    updateStatus(documentForSurface(surface));
    if (wasDirty !== dirty(t)) renderTabs();
    clearTimeout(t.previewTimer); t.previewTimer = setTimeout(() => updatePreview(surface.dataset.path).catch(fail), 250);
    scheduleSave(t);
  });
  editor.addEventListener('scroll', () => syncEditorScroll(surface));
  let statusFrame = 0;
  editor.addEventListener('editor-selection', () => {
    if (!statusFrame) statusFrame = requestAnimationFrame(() => { statusFrame = 0; if (surface.isConnected) updateStatus(documentForSurface(surface)); });
  });
  editor.addEventListener('task-toggle', run(async e => {
    const path = surface.dataset.path, t = tabs.get(path), buffer = t.buffer;
    await toggleEditorTask(path, t, editor, buffer, e.detail.line);
  }));
  editor.addEventListener('checkbox-toggle', run(async e => {
    const t = tabs.get(surface.dataset.path), buffer = t.buffer;
    const changed = await call('Edit', { source: buffer, line: e.detail.line, operation: 'checkbox' });
    if (tabs.get(surface.dataset.path) === t && t.buffer === buffer) applySource(editor, buffer, changed);
  }));
  editor.addEventListener('edit-planning', focused(e => editTaskAtCursor(e.detail.kind, e.detail.line)));
  editor.addEventListener('heading-menu', focused(async e => {
    const offset = editor.value.split('\n').slice(0, e.detail.line - 1).reduce((n, line) => n + line.length + 1, 0);
    showHeadingMenu(e.detail.button, () => editor.setSelectionRange(offset, offset));
  }));
  editor.addEventListener('follow-link', focused(e => followNoteLink(e.detail.target, surface.dataset.path)));
  find('preview').addEventListener('click', focused(async e => {
    const a = e.target.closest('a'); if (!a) return; e.preventDefault();
    const href = a.dataset.noteLink ?? a.getAttribute('href') ?? '';
    if (href.startsWith('#')) {
      const target = find('preview').querySelector(`[id="${CSS.escape(href.slice(1))}"]`);
      if (target) {
        for (let parent = target.parentElement; parent && parent !== find('preview'); parent = parent.parentElement) if (parent.hidden) parent.previousElementSibling?.updateFold?.(false);
        target.classList.add('preview-jump-highlight'); target.scrollIntoView({ block: 'center' });
      }
      return;
    }
    if (/^(https?:|mailto:)/i.test(href)) { await openExternal(href); return; }
    await followNoteLink(href, surface.dataset.path);
  }));
  mountIcons(surface);
}
function activateTab(id, restoreFocus = false) {
  const focusContent = () => {
    if (!restoreFocus) return;
    if (view === 'document') {
      const target = mode === 'edit' ? source : $('preview');
      if (mode === 'preview') target.tabIndex = 0;
      target.focus({ preventScroll: true });
    } else {
      const page = pages.get(view);
      if (page) { page.tabIndex = -1; page.focus({ preventScroll: true }); }
    }
  };
  if (view === 'document' && id === activeDocumentID && activeSurface === current()?.surface) { focusContent(); return; }
  rememberPosition();
  if (id.startsWith('file:') || duplicateViews.has(id)) {
    const t = duplicateViews.get(id) || tabs.get(id.slice(5)); if (!t) return;
    activeDocumentID = id; active = t.surface.dataset.path; view = 'document';
    setActiveSurface(t.surface); source = $('source'); vi = t.vi; mode = t.mode;
    showDocument();
    renderClocks();
  } else { view = id.slice(5); setActiveSurface(null); source = null; vi = null; }
  document.querySelectorAll('#ribbon [data-view]').forEach(b => { b.classList.toggle('active', b.dataset.view === view); b.setAttribute('aria-pressed', String(b.dataset.view === view)); });
  closeMobileSidebars(); renderTree();
  focusContent();
}
function setActiveSurface(surface) {
  if (activeSurface === surface) return;
  // Stable IDs refer to the focused document only; every other document uses
  // its own scoped data-ui elements, with no duplicate IDs across splits.
  if (activeSurface) {
    const panel = activeSurface.uiElements.get('context');
    panel.remove();
    if (activeSurface.contains(document.activeElement)) document.activeElement.blur();
    for (const el of [panel, ...panel.querySelectorAll('[data-ui]'), activeSurface, ...activeSurface.querySelectorAll('[data-ui]')]) el.removeAttribute('id');
  }
  activeSurface = surface;
  if (surface) {
    const panel = surface.uiElements.get('context');
    document.querySelector('main').after(panel);
    for (const el of [panel, ...panel.querySelectorAll('[data-ui]')]) el.id = el.dataset.ui;
    for (const el of [surface, ...surface.querySelectorAll('[data-ui]')]) el.id = el.dataset.ui;
  }
}
function closeViewTab(id) {
  layout.remove(id);
  if (!layout.tabs.size) { active = ''; view = 'welcome'; setActiveSurface(null); setView(workspace.id ? 'agenda' : 'welcome'); }
}
function renderTree() {
  renderJournalSetting();
  const openFolders = new Set([...$('tree').querySelectorAll('details[open]')].map(e => e.dataset.path));
  const nodes = new Map([['', { folders: [], files: [] }]]);
  for (const f of workspace.files) {
    if (isSettingsFile(f.path)) continue;
    const parts = f.path.split('/'); parts.pop(); const parent = parts.join('/');
    if (!nodes.has(parent)) nodes.set(parent, { folders: [], files: [] });
    if (f.directory) { nodes.set(f.path, nodes.get(f.path) || { folders: [], files: [] }); nodes.get(parent).folders.push(f.path); }
    else nodes.get(parent).files.push(f.path);
  }
  const render = p => {
    const n = nodes.get(p); if (!n) return '';
    return n.folders.map(f => `<details data-path="${esc(f)}" ${openFolders.has(f) || active.startsWith(f + '/') ? 'open' : ''}><summary>${esc(f.split('/').pop())}<button class="icon-button folder-actions" data-folder="${esc(f)}" title="Folder actions" aria-label="Actions for folder ${esc(f)}" aria-haspopup="menu">${icon('kebab')}</button></summary>${render(f)}</details>`).join('') + n.files.map(f => `<div class="tree-file-row"><button data-open="${esc(f)}" title="${esc(f)}" class="${f === active && view === 'document' ? 'active' : ''}"><span class="file-name">${esc(f.split('/').pop().replace(/\.org$/i, ''))}</span></button><button class="icon-button tree-file-actions" data-file-actions="${esc(f)}" aria-label="Actions for file ${esc(f)}" aria-haspopup="menu">${icon('kebab')}</button></div>`).join('');
  };
  $('tree').innerHTML = render('') || empty(workspace.id ? 'No Org files' : 'No workspace open');
  $('tree').querySelectorAll('[data-open]').forEach(el => { el.draggable = true; el.dataset.movePath = el.dataset.open; });
  $('tree').querySelectorAll('details').forEach(el => { el.dataset.dropFolder = el.dataset.path; });
  $('tree').querySelectorAll('summary').forEach(el => { el.draggable = true; el.dataset.movePath = el.parentElement.dataset.path; });
  $('tree').dataset.dropFolder = '';
  if (workspace.id) $('tree').insertAdjacentHTML('afterbegin', '<div class="tree-root" data-drop-folder="" title="Drop here to move to the workspace root">Workspace</div>');
}
function setView(next) {
  if (next === 'document') { renderTabs(); layout.select(layout.tabs.has(activeDocumentID) ? activeDocumentID : 'file:' + active); }
  else layout.open('view:' + next, { title: pageNames[next], icon: next === 'welcome' ? 'folder' : next, element: pages.get(next) });
  if (next === 'search') $('search-input').focus();
}
async function openWorkspace() {
  if (movingFile) return;
  if ([...tabs.values()].some(t => dirty(t) || t.saving)) {
    if (native && window.OrbitalNoteAndroid) { await chooseWorkspace(true); await refresh(); return; }
    // An occupied native desktop window keeps its buffers when the chooser
    // launches another folder. In-place switches still require clean tabs.
    if (!native || !workspace.id) {
      notify('Wait for your edits to save, or close your edited tabs before switching workspaces.'); return;
    }
  }
  let next;
  if (workspace.folderRole) {
    if (window.dispatchEvent(new Event('workspace:access', {cancelable: true}))) window.location.assign('/access');
    return;
  }
  if (native) {
    const folders = await recentWorkspaces();
    let folder = '';
    if (folders.length > 1) {
      const data = await dialog('Switch workspace', `<label>Workspace<select name="folder"><option value="">Choose another folder…</option>${folders.map((p, i) => `<option value="${i}">${esc(p)}</option>`).join('')}</select></label><p>Each folder has its own sync connection.</p>`, 'Open');
      if (!data) return;
      folder = folders[data.get('folder')] || '';
    }
    next = await chooseWorkspace(false, folder);
  }
  else { const path = await askText('Open workspace', 'Absolute path to an existing folder', '', 'Open folder'); if (!path) return; next = await call('Open', { path }); }
  if (!next?.id || next.id === workspace.id) return;
  actionHistory = createActionHistory(); agendaRepeatUndo.clear();
  restoringLayout = true; for (const t of [...tabs.values(), ...duplicateViews.values()]) disposeDocument(t); duplicateViews.clear(); tabs.clear(); layout.reset(); active = ''; setActiveSurface(null); view = 'agenda'; openSequence++; workspace = next; await refreshData(); await restoreLayout();
  loadRecent();
}
async function refreshData() {
  const id = workspace.id;
  if (!id) return;
  if (workspace.warnings.length) notify(workspace.warnings.join('\n'), 'error');
  const [data, tagData] = await Promise.all([call('Calendar', { id }), call('Tags', { id })]); if (id !== workspace.id) return; baseEntries = data; occurrenceRange = ''; updateOccurrences(); tags = tagData;
  $('workspace-name').textContent = workspace.name;
  if (workspace.folderRole) {
    document.title = `${workspace.name} · OrbitalNote Workspaces`;
    $('settings-open').textContent = 'Workspace access…';
    document.body.dataset.folderRole = workspace.folderRole;
    $('open-workspace').title = 'Workspace access';
  }
  $('agenda-count').textContent = entries.filter(e => !e.done && e.stamp.date === today()).length || '';
  $('today-label').textContent = dateLabel(today());
  renderTree(); renderAgenda(); renderCalendar(); renderTags();
  await workspaceSettings.refresh();
}
async function refresh() {
  if (movingFile) return;
  if (refreshing) return; refreshing = true;
  try {
    const next = await call('Status');
    if (next.id !== workspace.id) return; // Workspace changes are coordinated by openWorkspace.
    if (next.version === workspace.version && next.folderRole === workspace.folderRole) return;
    const roleChanged = workspace.folderRole !== next.folderRole;
    workspace = next;
    if (roleChanged) {
      $('calendar-grid').renderedHTML = null;
      for (const t of [...tabs.values(), ...duplicateViews.values()]) {
        // Keep an already-dirty buffer available to copy after a downgrade.
        if (next.folderRole === 'viewer') {
          clearTimeout(t.saveTimer);
          if (!dirty(t)) t.mode = 'preview';
        }
        if (t.surface) renderDocument(t);
      }
      if (next.folderRole === 'viewer' && current()?.surface && !dirty(current())) setMode('preview');
    }
    if (next.warnings.length) notify(next.warnings.join('\n'));
    await refreshData();
    for (const [p, t] of tabs) {
      if (t.saving) continue;
      try {
        const note = await call('Read', { id: workspace.id, path: p });
        if (tabs.get(p) !== t || t.saving) continue;
        if (note.revision !== t.revision) {
          if (dirty(t)) t.conflict = true;
          else { if (active === p && view === 'document') rememberPosition(); const updated = tabFrom(note, t); tabs.set(p, updated); renderDocumentViews(p); if (active === p && view === 'document') showDocument(); }
        }
      } catch { if (tabs.get(p) === t) t.conflict = true; }
    }
    renderTabs(); for (const t of tabs.values()) { updateStatus(t); renderLocalGraph(t, t.surface); }
  } finally { refreshing = false; }
}
async function openNote(path, line) {
  rememberPosition(); const request = ++openSequence, id = workspace.id;
  if (!tabs.has(path)) {
    const note = await call('Read', { id, path });
    if (request !== openSequence || id !== workspace.id) return;
    tabs.set(path, tabFrom(note));
  }
  renderTabs(); layout.select('file:' + path);
  const i = recent.indexOf(path); if (i >= 0) recent.splice(i, 1); recent.unshift(path);
  localStorage.setItem('org-recent-' + workspace.key, JSON.stringify(recent.slice(0, 30)));
  if (line) {
    const pos = source.value.split('\n').slice(0, line - 1).reduce((n, s) => n + s.length + 1, 0);
    setMode('edit'); source.focus(); source.jumpTo(pos); syncScroll();
  }
}
function showDocument() {
  const t = current(); if (!t) return;
  renderDocument(t);
  renderContext(t); updateStatus(); setMode(mode);
  renderNavigation(t);
  const path = active, id = workspace.id;
}
function renderDocument(t) {
  if (!t.surface) return;
  const editor = t.surface.querySelector('[data-ui="source"]');
  if (editor.value !== t.buffer) { if (t.focusTitle) editor.syncValue(t.buffer); else { editor.value = t.buffer; editor.setSelectionRange(t.position, t.position); editor.scrollTop = t.scroll; t.vi.reset(); } }
  if (t.initialFoldState) {
    editor.foldHeading(t.initialFoldState === 'folded' ? 'fold-all' : 'unfold-all');
    delete t.initialFoldState;
  }
  setPreview(t, t.html);
  updateMode(t);
  renderContext(t, t.surface);
  syncEditorScroll(t.surface); updateStatus(t);
  if (t.mode === 'preview') hydrateImages(t);
}
function renderContext(doc, surface = activeSurface) {
  if (!surface) return;
  const outline = surface.uiElements.get('outline');
  const signature = JSON.stringify(doc.headings.map(h => [h.line, h.level, h.title]));
  if (outline.renderedSignature !== signature) {
    outline.renderedSignature = signature;
    const closed = new Set([...outline.querySelectorAll('details:not([open])')].map(d => d.dataset.key));
    outline.headingState = reconcileOutline(outline.headingState, (doc.outlineSource ?? doc.source).replace(/\r\n?/g, '\n'), doc.headings);
    const fragment = document.createElement('div');
    const stack = [{ level: 0, element: fragment }];
    for (const h of outline.headingState.headings) {
      while (stack.length > 1 && stack.at(-1).level >= h.level) stack.pop();
      const details = document.createElement('details'); details.dataset.heading = String(h.line); details.dataset.key = h.key; details.open = !closed.has(h.key);
      details.innerHTML = `<summary><button data-jump="${h.line}">${esc(h.title || 'Untitled heading')}</button></summary>`;
      stack.at(-1).element.append(details); stack.push({ level: h.level, element: details });
    }
    patchHTML(outline, doc.headings.length ? fragment.innerHTML : '<p class="empty">No headings</p>');
    for (const details of outline.querySelectorAll('details')) details.open = !closed.has(details.dataset.key);
  }
  renderLocalGraph(doc, surface);
  const sidebarField = (key,value,keyword) => `<button data-sidebar-field="${esc(key)}" data-keyword="${keyword}"><strong>${esc(keyword ? noteFields[key] || key : propertyLabel(key))}</strong> ${keyword && key === 'FILETAGS' ? noteTags(value) : esc(value)}</button>`;
  setHTML(surface.uiElements.get('properties'), Object.entries(doc.metadata || {}).map(([k,v]) => sidebarField(k,v,true)).join('') + Object.entries(doc.properties || {}).map(([k,v]) => sidebarField(k,v,false)).join('') + '<button data-sidebar-field="">+ Add property</button>');
}
async function renderLocalGraph(doc, surface) {
  const root = surface?.uiElements.get('local-graph');
  if (!root || !workspace.id) return;
  const path = surface.dataset.path, id = workspace.id;
  const signature = JSON.stringify([id, workspace.version, path, doc.links]);
  if (root.graphSignature === signature) return;
  root.graphSignature = signature;
  try {
    const backlinks = await call('Backlinks', { id, path });
    if (workspace.id !== id || root.graphSignature !== signature) return;
    patchHTML(root, localGraphHTML(path, localNeighbors(path, doc.links, backlinks, workspace.files)));
  } catch {
    if (root.graphSignature === signature) { root.graphSignature = null; patchHTML(root, '<p class="local-graph-empty">Linked notes could not be loaded.</p>'); }
  }
}
function setHTML(element, html) { patchHTML(element, html); }
const noteFields = { TITLE: 'Title', FILETAGS: 'Tags', DESCRIPTION: 'Description', AUTHOR: 'Author', CATEGORY: 'Category' };
function displayFieldValue(key,value) {
  if (key !== 'EFFORT') return value;
  const duration = /^(\d+):([0-5]\d)$/.exec(value);
  if (!duration) return value;
  return [Number(duration[1]) && `${Number(duration[1])} hr`, Number(duration[2]) && `${Number(duration[2])} min`].filter(Boolean).join(' ') || '0 min';
}
function editDisplayedValue(button, key, keyword, t, heading = null) {
  if (workspace.folderRole === 'viewer') return;
  const buffer = t.buffer, editor = t.surface.uiElements.get('source'), path = t.surface.dataset.path;
  if (buffer !== (t.outlineSource ?? t.source).replace(/\r\n?/g,'\n')) {
    notify('The note changed. Please try again.'); return;
  }
  const original = keyword ? t.metadata?.[key] : (heading ? heading.properties : t.properties)?.[key];
  const row = document.createElement('form');
  row.className = 'note-value-edit';
  row.innerHTML = `<label>${esc(keyword ? noteFields[key] || key : propertyLabel(key))}<input required></label><button type="submit">Save</button><button type="button">Cancel</button>`;
  const input = row.querySelector('input');
  input.value = original ?? '';
  button.hidden = true; button.after(row); input.focus(); input.select();
  const close = () => { row.remove(); button.hidden = false; button.focus({preventScroll:true}); };
  row.querySelector('[type=button]').onclick = close;
  row.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  row.onsubmit = run(async e => {
    e.preventDefault();
    if (!liveDocument(path,t) || buffer !== t.buffer) { notify('The note changed. Please reopen the field.'); close(); return; }
    const value = input.value;
    const changed = await call('Edit', {source:buffer, line:heading?.line, operation:keyword ? 'file-metadata' : heading ? 'property' : 'file-property', value:JSON.stringify(keyword ? {[key]:value} : {name:key,value})});
    if (liveDocument(path,t) && buffer === t.buffer) applySource(editor,buffer,changed);
    close();
  });
}
function noteTags(value) {
  return value.split(/[:\s]+/).filter(Boolean).map(tag => `<span class="note-tag" style="--tag-ink:${tagInk(tag)}">${esc(tag)}</span>`).join(' ');
}
function noteHeader(t) {
  const meta = t.metadata || {};
  const title = meta.TITLE?.trim();
  const field = (key, value, keyword) => {
    const label = keyword ? noteFields[key] || key : propertyLabel(key);
    const display = key === 'FILETAGS' && keyword ? noteTags(value) : esc(displayFieldValue(key,value));
    return `<button class="note-detail" data-note-field="${esc(key)}" data-keyword="${keyword}"><span>${esc(label)}</span><strong>${display}</strong></button>`;
  };
  const headline = title ? `<button class="note-headline" data-note-field="TITLE" data-keyword="true" title="Edit note title">${esc(title)}</button>` : '';
  const description = meta.DESCRIPTION ? `<button class="note-description" data-note-field="DESCRIPTION" data-keyword="true">${esc(meta.DESCRIPTION)}</button>` : '';
  const details = Object.entries(meta).filter(([k]) => Object.hasOwn(noteFields, k) && !['TITLE','DESCRIPTION'].includes(k)).map(([k,v]) => field(k,v,true)).join('') + Object.entries(t.properties || {}).map(([k,v]) => field(k,v,false)).join('');
  return headline || description || details ? `<header class="note-front">${headline}${description}<div class="note-details">${details}</div></header>` : '';
}

async function editNoteField(initial = '', keyword = false, heading = null) {
  const t = current(), path = active, editor = source;
  if (!t || workspace.folderRole === 'viewer' || $('modal').open) return;
  const buffer = t.buffer, doc = await call('Preview', { source: buffer });
  if (active !== path || !liveDocument(path,t) || buffer !== t.buffer || $('modal').open) return;
  const props = heading?.properties || (heading ? {} : doc.properties) || {};
  const choices = [];
  if (!heading) for (const [key,label] of Object.entries(noteFields)) choices.push({key,label,keyword:true,value:doc.metadata?.[key]});
  for (const key of new Set([...Object.keys(props), 'OWNER','EFFORT','LOCATION','CUSTOM_ID'])) {
    choices.push({key,label:propertyLabel(key),value:props[key]});
  }
  const selected = choices.findIndex(c => c.key === initial && !!c.keyword === keyword);
  const form = dialog(heading ? 'Heading properties' : 'File properties',
    `<p class="field-scope">${heading ? 'Heading' : 'File'} · ${esc(heading ? heading.title : path)}</p><label>Property<select name="field"><option value="">Choose a property…</option>${choices.map((c,i) => `<option value="${i}" ${i === selected ? 'selected' : ''}>${esc(c.label)}${c.value ? ' · '+esc(c.value) : ''}</option>`).join('')}<option value="custom">Custom property…</option></select></label><label hidden>Property name<input name="key" placeholder="e.g. REVIEWER"></label><label>Value<input name="value"></label><label hidden><input type="checkbox" name="remove"> Remove this property</label>`, 'Save property');
  const body = $('modal-body'), select = body.querySelector('select'), input = body.querySelector('[name=value]'), custom = body.querySelector('[name=key]'), remove = body.querySelector('[name=remove]');
  const durations = document.createElement('datalist'); durations.id = 'property-durations';
  for (const duration of ['0:15','0:30','0:45','1:00','2:00','4:00']) durations.append(new Option(displayFieldValue('EFFORT',duration),duration));
  body.append(durations);
  select.required = true;
  const update = () => {
    const c = select.value !== '' && choices[select.value];
    custom.parentElement.hidden = select.value !== 'custom'; custom.required = !custom.parentElement.hidden;
    input.value = c?.value ?? ''; input.disabled = !select.value;
    input.placeholder = c?.key === 'EFFORT' ? '0:30' : c?.key === 'FILETAGS' ? 'work design' : c?.key === 'OWNER' ? 'Name' : '';
    if (c?.key === 'EFFORT') input.setAttribute('list',durations.id); else input.removeAttribute('list');
    remove.parentElement.hidden = c?.value == null; remove.checked = false;
  };
  update(); select.addEventListener('change', () => {
    update();
    queueMicrotask(() => (select.value === 'custom' ? custom : input).focus());
  });
  if (selected >= 0) input.focus();
  const data = await form;
  if (!data || active !== path || !liveDocument(path,t) || buffer !== t.buffer) return;
  const choice = choices[data.get('field')], key = choice?.key || data.get('key').trim(), value = data.get('value');
  const changed = await call('Edit', { source:buffer, line:heading?.line, operation:choice?.keyword ? 'file-metadata' : heading ? 'property' : 'file-property',
    value:JSON.stringify(choice?.keyword ? { [key]: data.has('remove') ? '' : value } : {name:key,value,remove:data.has('remove')}) });
  if (active === path && liveDocument(path,t) && buffer === t.buffer) applySource(editor,buffer,changed);
}
function formatLogbookClocks(logbook) {
  for (const paragraph of logbook.querySelectorAll(':scope > p')) {
    if (paragraph.children.length) continue; // Preserve Org links and inline formatting.
    const lines = paragraph.textContent.trim().split('\n');
    const clock = /^CLOCK:\s*\[([^\]]+?) (\d{1,2}:\d{2})\](?:\s*(?:--|–)\s*\[([^\]]+?) (\d{1,2}:\d{2})\](?:\s*=>\s*(\d+:\d{2}))?)?$/;
    if (!lines.some(line => clock.test(line.trim()))) continue;
    for (const line of lines) {
      const row = document.createElement('p');
      const match = clock.exec(line.trim());
      if (match) {
        const [, date, start, endDate, end, duration] = match;
        row.className = 'activity-clock';
        const day = document.createElement('span'), times = document.createElement('span');
        day.textContent = date;
        times.textContent = end ? `${start} – ${endDate === date ? '' : endDate + ' '}${end}` : `${start} · Running`;
        row.append(day, times);
        if (duration) {
          const elapsed = document.createElement('strong');
          const [hours, minutes] = duration.split(':');
          elapsed.textContent = `${Number(hours)}h ${Number(minutes)}m`;
          row.append(elapsed);
        }
      } else row.textContent = line;
      paragraph.before(row);
    }
    paragraph.remove();
  }
}
function setPreview(t, html) {
  // A hidden reading view has no work to do while typing in source. Build it
  // on entry, while still updating any other visible reading views of the file.
  if (t.mode !== 'preview') return;
  const preview = t.surface.querySelector('[data-ui="preview"]'), prefix = t.surface.dataset.previewPrefix;
  const preparedSource = (t.outlineSource ?? t.source).replace(/\r\n?/g, '\n');
  const header = noteHeader(t);
  if (preview.renderedHTML === html && preview.renderedHeader === header && preview.preparedSource === preparedSource && preview.renderedRole === workspace.folderRole) return;
  preview.renderedRole = workspace.folderRole;
  preview.renderedHeader = header;
  preview.preparedSource = preparedSource;
  const scroll = preview.scrollTop;
  preview.renderedHTML = html;
  preview.replaceChildren(noteFragment(html));
  // Planning is supporting document metadata, rather than body prose. Only
  // decorate standalone planning paragraphs; mixed content stays untouched.
  for (const paragraph of preview.querySelectorAll('p')) {
    const text = paragraph.textContent;
    const prefix = /^\s*(?:(?:SCHEDULED|DEADLINE|CLOSED):[ \t]*(?:<\d{4}-[^>\n]+>|\[\d{4}-[^\]\n]+\])\s*)+/.exec(text);
    const event = !prefix && /^\s*<(\d{4}-\d\d-\d\d[^>\n]*)>(?=\s|$)\s*/.exec(text);
    if ((!prefix && !event) || paragraph.closest('blockquote,li,td,details')) continue;
    const planning = document.createElement('div');
    planning.className = 'preview-planning';
    paragraph.before(planning);
    // Remove just the matched text, retaining links and emphasis in the prose.
    const nodes = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
    let remaining = (prefix || event)[0].length;
    while (remaining && nodes.nextNode()) {
      const node = nodes.currentNode, count = Math.min(node.length, remaining);
      node.deleteData(0, count); remaining -= count;
    }
    if (!paragraph.textContent.trim() && !paragraph.querySelector('img')) paragraph.remove();
    for (const match of event ? [[null,'EVENT',event[1]]] : prefix[0].matchAll(/(SCHEDULED|DEADLINE|CLOSED):\s*[<\[]([^>\]]+)[>\]]/g)) {
      const editable = match[1] !== 'CLOSED' && planning.closest('[class^="outline-text-"]');
      const item = document.createElement(editable ? 'button' : 'span'), label = document.createElement('span');
      if (item.tagName === 'BUTTON') {
        item.type = 'button'; item.dataset.planningKind = match[1].toLowerCase();
        item.setAttribute('aria-label', `Edit task ${match[1].toLowerCase()}`);
      }
      label.className = 'preview-planning-label';
      label.textContent = match[1][0] + match[1].slice(1).toLowerCase();
      const value = match[2].replace(/^(\d{4})-(\d\d)-(\d\d)(?: [A-Za-z]{3}\b)?/, (_,y,m,d) =>
        new Date(Number(y),Number(m)-1,Number(d),12).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'}));
      item.append(label, document.createTextNode(' ' + value));
      planning.append(item);
    }
  }
  // Older Org files keep repeat history outside LOGBOOK. Collect only history
  // entries owned by this heading; retain ordinary list items and nested notes.
  for (const content of preview.querySelectorAll('[class^="outline-text-"]')) {
    const history = [];
    for (const child of [...content.children]) {
      if (child.matches('.preview-logbook')) history.push(child);
      else if (child.matches('ul')) {
        for (const item of [...child.children]) {
          if (/^State\s+"[^"]+"\s+from\s+"[^"]*"\s+\[\d{4}-\d{2}-\d{2}[^\]]*\]/.test(item.textContent.trim()) && !item.querySelector('ul, ol')) history.push(item);
        }
      }
    }
    if (!history.length) continue;
    const details = document.createElement('details');
    const summary = document.createElement('summary'); summary.textContent = 'Activity';
    details.className = 'preview-properties preview-activity';
    details.append(summary); history[0].closest('ul, .preview-logbook').before(details);
    for (const entry of history) {
      if (entry.matches('li')) {
        const list = entry.parentElement, change = document.createElement('div');
        change.append(...entry.childNodes); details.append(change); entry.remove();
        if (!list.children.length) list.remove();
      } else {
        formatLogbookClocks(entry);
        details.append(entry);
      }
    }
  }
  for (const details of preview.querySelectorAll('details')) {
    if (details.querySelector(':scope > summary')?.textContent !== 'Properties') continue;
    if (!t.focusTitle && !details.closest('[id^="outline-container-"]') && Object.keys(t.properties || {}).length) details.remove();
    else {
      const table = details.querySelector(':scope > table');
      if (!table) continue;
      table.classList.add('heading-properties');
      table.setAttribute('aria-label', 'Properties');
      details.replaceWith(table);
      const planning = table.nextElementSibling;
      if (planning?.classList.contains('preview-planning')) table.before(planning);
    }
  }
  const checkboxLines = []; let block = false, drawer = false;
  t.buffer.split('\n').forEach((line, index) => {
    if (/^\s*#\+begin_/i.test(line)) block = true;
    else if (/^\s*#\+end_/i.test(line)) { block = false; return; }
    if (block) return;
    if (/^\s*:[\w]+:\s*$/.test(line)) { drawer = !/^\s*:END:/i.test(line); return; }
    if (!drawer && /^\s*(?:[-+]|\d+[.)])\s+\[[ X-]\]/.test(line)) checkboxLines.push(index + 1);
  });
  const items = [...preview.querySelectorAll('li.checked, li.unchecked, li.indeterminate')];
  if (items.length === checkboxLines.length) items.forEach((item, index) => {
    const box = document.createElement('button'); box.type = 'button'; box.className = 'preview-checkbox'; box.setAttribute('role', 'checkbox');
    const state = item.classList.contains('checked') ? 'true' : item.classList.contains('indeterminate') ? 'mixed' : 'false';
    box.setAttribute('aria-checked', state); box.setAttribute('aria-label', 'Toggle checklist item'); box.textContent = state === 'true' ? '✓' : state === 'mixed' ? '−' : '';
    item.classList.add('interactive-checkbox'); item.prepend(box);
    box.addEventListener('click', run(async () => {
      const buffer = t.buffer, scroll = preview.scrollTop;
      const changed = await call('Edit', { source: buffer, line: checkboxLines[index], operation: 'checkbox' });
      if (t.buffer !== buffer || !t.surface.isConnected) return;
      applySource(t.surface.querySelector('[data-ui="source"]'), buffer, changed);
      // Source updates may focus the editor; keep reading interaction in this pane.
      box.focus({ preventScroll: true }); preview.scrollTop = scroll;
      await updatePreview(t.path);
    }));
  });
  // Org headings use document-local IDs. Namespace them when several notes
  // share a window, including their in-document links.
  for (const el of preview.querySelectorAll('[id]')) el.id = prefix + el.id;
  for (const link of preview.querySelectorAll('a[href^="#"]:not([data-note-link])')) link.setAttribute('href', '#' + prefix + link.getAttribute('href').slice(1));
  const previewOutline = new Map(t.headings.map(h => [prefix + h.previewId, h]));
  for (const heading of preview.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
    const title = heading.textContent.trim();
    for (const tag of heading.querySelectorAll('.tags > span')) {
      tag.classList.add('note-tag');
      tag.style.setProperty('--tag-ink', tagInk(tag.textContent.trim()));
    }
    // The exporter starts the heading with a newline. After an inline gutter
    // anchor that newline would render as a space before the title.
    if (heading.firstChild?.nodeType === Node.TEXT_NODE) {
      heading.firstChild.data = heading.firstChild.data.trimStart();
    }
    const controls = document.createElement('span'); controls.className = 'heading-gutter-anchor'; heading.prepend(controls);
    const task = previewOutline.get(heading.id);
    if (task) {
      heading.dataset.sourceLine = String(task.line);
      heading.parentElement.classList.add('preview-section');
      heading.classList.toggle('org-clocked', !!task.clock);
      if (task.clock) {
        const badge = document.createElement('span'); badge.className = 'heading-clock-status';
        badge.textContent = '◷ Clocking'; badge.setAttribute('aria-label', 'Clock running'); heading.append(badge);
      }
      const selectHeading = () => {
         layout.select(t.surface.dataset.viewId);
        const offset = t.buffer.split('\n').slice(0, task.line - 1).reduce((n, line) => n + line.length + 1, 0);
        source.setSelectionRange(offset, offset); t.previewHeading = heading.id;
      };
      const properties = heading.nextElementSibling?.querySelector(':scope > table.heading-properties');
      if (properties) {
        for (const row of properties.rows) {
          const key = row.firstElementChild.textContent, cell = row.querySelector('td');
          if (!cell || !Object.hasOwn(task.properties || {}, key)) continue;
          const button = document.createElement('button');
          button.className = 'property-cell'; button.textContent = displayFieldValue(key,cell.textContent);
          button.setAttribute('aria-label', `Edit ${propertyLabel(key)}: ${button.textContent}`);
          row.firstElementChild.textContent = propertyLabel(key);
          cell.replaceChildren(button);
          button.onclick = () => { selectHeading(); editDisplayedValue(button,key,false,t,task); };
        }
      }
      for (const planning of heading.parentElement.querySelectorAll('[data-planning-kind]')) {
        if (planning.closest('[id^="' + prefix + 'outline-container-"]') !== heading.parentElement) continue;
        planning.addEventListener('click', run(async () => { selectHeading(); await editTaskAtCursor(planning.dataset.planningKind); }));
      }
      const menu = document.createElement('button'); menu.type = 'button'; menu.className = 'heading-menu-button'; menu.innerHTML = icon('kebab');
      menu.setAttribute('aria-label', 'Heading actions'); menu.setAttribute('aria-haspopup', 'menu');
      menu.addEventListener('click', e => { e.stopPropagation(); showHeadingMenu(menu, selectHeading); }); controls.append(menu);
      const state = heading.querySelector('.todo');
      if (state && task.state) {
        const toggle = document.createElement('button'); toggle.type = 'button'; toggle.className = `task-state ${task.done ? 'org-done' : 'org-todo'}`; toggle.textContent = task.state;
        toggle.setAttribute('aria-label', `${task.done ? 'Reopen' : 'Complete'} task: ${task.state}`);
        toggle.addEventListener('click', run(async e => { e.stopPropagation(); selectHeading(); await headingAction('complete'); }));
        state.replaceWith(toggle);
      }
      const label = document.createElement('span'); label.className = 'preview-heading-title';
      if (state && task.state) label.classList.add('task-heading-title');
      (heading.querySelector(':scope > .priority') || heading.querySelector('.task-state') || controls).after(label);
      while (label.nextSibling && !label.nextSibling.matches?.('.tags, .heading-clock-status')) label.append(label.nextSibling);
      let press;
      label.addEventListener('pointerdown', e => { press = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch', time: e.timeStamp }; });
      label.addEventListener('pointermove', e => {
        if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) press.cancelled = true;
      });
      for (const type of ['pointercancel', 'contextmenu']) label.addEventListener(type, () => { if (press) press.cancelled = true; });
      label.addEventListener('click', e => {
        if (e.target.closest('a,button,input,summary,[role="button"]') || !window.getSelection()?.isCollapsed ||
            press?.cancelled || (press?.touch && e.timeStamp - press.time > 500)) return;
        const shortcut = $('preview-heading-shortcut').value;
        if ((shortcut === 'primary' && primaryModifier(e) && !e.altKey && !e.shiftKey) ||
            (shortcut === 'alt' && e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey)) {
          menu.click(); return;
        }
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        t.previewHeading = heading.id;
      });
    }
    const body = heading.nextElementSibling;
    if (!task || !body?.className.startsWith('outline-text-') || !(body.children.length || body.textContent.trim())) continue;
    // Keep the accessible disclosure separate from the selectable title: Org
    // titles may contain links, which must not be nested inside a button.
    const button = document.createElement('button'); button.type = 'button'; button.className = 'preview-title-disclosure';
    button.innerHTML = icon('right');
    button.setAttribute('aria-controls', body.id);
    heading.updateFold = (collapsed, sync = true) => {
      body.hidden = collapsed;
      heading.classList.toggle('is-folded', collapsed);
      button.setAttribute('aria-expanded', String(!collapsed));
      button.setAttribute('aria-label', `${collapsed ? 'Expand' : 'Collapse'} heading: ${title}`);
      if (sync && heading.dataset.sourceHeading !== undefined) t.documentView.fold(Number(heading.dataset.sourceHeading), collapsed);
    };
    heading.updateFold(false, false);
    button.addEventListener('click', e => {
      t.previewHeading = heading.id;
      t.documentView.fold(Number(heading.dataset.sourceHeading), !body.hidden, primaryModifier(e));
    });
    controls.prepend(button);
  }
  if (preview.querySelector('.src-mermaid, .src-latex') || /\\\(|\\\[|\$/.test(preview.textContent)) {
    import('./vendor/rich.js').then(module => module.renderRichPreview(preview)).catch(fail);
  }
  if (!t.focusTitle) preview.insertAdjacentHTML('afterbegin', header);
  if (workspace.folderRole === 'viewer') {
    for (const button of preview.querySelectorAll('button:not(.preview-title-disclosure)')) button.disabled = true;
  }
  preview.scrollTop = scroll;
  t.documentView.prepare(preparedSource);
}
function updateStatus(t = current()) {
  if (!t?.surface) return;
  const find = id => t.surface.uiElements.get(id), editor = find('source');
  const displayPath = t.surface.dataset.path.replace(/\.org$/i, ''), titleButton = find('edit-file-title');
  if (titleButton.textContent !== displayPath) titleButton.textContent = displayPath;
  titleButton.disabled = workspace.folderRole === 'viewer';
  find('save-state').textContent = t.saving ? 'Saving…' : t.conflict ? 'External change · buffer preserved' : t.saveError ? 'Auto-save failed · edits retained' : dirty(t) ? 'Waiting to save…' : document.body.dataset.cloudStatus || 'Saved to disk';
  find('save').disabled = !dirty(t) || t.saving || t.conflict;
  find('conflict').hidden = !t.conflict;
  const { line, column } = editor.cursorPosition();
  const label = `Ln ${line}, Col ${column}`;
  if (find('cursor').textContent !== label) find('cursor').textContent = label;
}
function syncEditorScroll(surface) { /* The rich editor owns wrapping, highlighting and scrolling. */ }
function syncScroll() { if (activeSurface) syncEditorScroll(activeSurface); }
function setMode(next) {
  const t = current(); if (!t) return;
  if (workspace.folderRole === 'viewer') next = 'preview';
  next = next === 'preview' ? 'preview' : 'edit';
  const anchor = next !== t.mode ? t.documentView.capture(t.mode) : null;
  source.setRawSource(next === 'edit' && !!t.rawSource);
  mode = t.mode = next === 'preview' ? 'preview' : 'edit'; updateMode(t);
  if (mode === 'edit') source.refresh();
  if (mode === 'preview') { setPreview(t, t.html); hydrateImages(t); if (dirty(t)) updatePreview(active).catch(fail); }
  if (anchor) {
    if (mode === 'edit') source.focus({ preventScroll: true });
    t.documentView.restore(mode, anchor);
  }
  layout.changed();
}
function updateMode(t) {
  t.surface.querySelector('[data-ui="panes"]').dataset.mode = t.mode;
  t.surface.uiElements.get('context').dataset.mode = t.mode;
  const toggle = t.surface.querySelector('[data-ui="preview-toggle"]'), label = t.mode === 'edit' ? 'Read preview' : 'Edit source';
  t.surface.uiElements.get('note-properties').disabled = workspace.folderRole === 'viewer';
  toggle.disabled = workspace.folderRole === 'viewer';
  if (toggle.dataset.renderedMode === t.mode) return;
  toggle.dataset.renderedMode = t.mode;
  toggle.innerHTML = icon(t.mode === 'edit' ? 'book' : 'pencil'); toggle.title = label; toggle.setAttribute('aria-label', label); toggle.setAttribute('aria-pressed', String(t.mode === 'preview'));
}
async function updatePreview(path = active) {
  const t = tabs.get(path); if (!t) return;
  const seq = t.previewSequence = (t.previewSequence || 0) + 1, buffer = t.buffer;
  const doc = await call('Preview', { source: buffer });
  if (seq !== t.previewSequence || t.buffer !== buffer || tabs.get(path) !== t) return;
  t.html = doc.html; t.headings = doc.headings; t.links = doc.links; t.outlineSource = buffer; t.properties = doc.properties; t.metadata = doc.metadata;
  renderDocumentViews(path); if (doc.warning) notify(doc.warning);
}
function relativePath(target, path = active) {
  const parts = path.split('/'); parts.pop();
  target = decodeURIComponent(target.replace(/^file:/, '').split('::')[0]);
  if (target.startsWith('/') || target.includes('\\') || /^[a-z]+:/i.test(target)) throw new Error('Link must stay inside the workspace');
  for (const p of target.split('/')) { if (p === '..') { if (!parts.length) throw new Error('Link leaves the workspace'); parts.pop(); } else if (p !== '.' && p) parts.push(p); }
  return parts.join('/');
}
async function followNoteLink(target, origin = active) {
  if (/^(https?:|mailto:)/i.test(target)) return openExternal(target);
  const [file, search = ''] = target.split('::');
  const local = target.startsWith('#') || target.startsWith('*');
  const path = local ? origin : relativePath(file, origin), headingTarget = decodeURIComponent(local ? target : search);
  if (!headingTarget) return openLinkedNote(path, undefined, origin);
  const t = tabs.get(path), doc = t ? await call('Preview', { source: t.buffer }) : await call('Read', { id: workspace.id, path });
  const heading = doc.headings.find(h => headingTarget.startsWith('#') ? h.properties?.CUSTOM_ID === headingTarget.slice(1) : h.title === headingTarget.replace(/^\*+\s*/, ''));
  if (!heading) { notify('Heading not found in ' + path, 'error'); return; }
  return openLinkedNote(path, heading.line, origin);
}
let noteNavigationBusy = false;
function navigationEntry(t = current()) {
  const editor = t.surface.querySelector('[data-ui="source"]');
  return { path: t.surface.dataset.path, position: editor.selectionStart, scroll: editor.scrollTop,
    previewScroll: t.surface.querySelector('[data-ui="preview"]').scrollTop, mode: t.mode,
    revision: t.revision, folds: editor.getFoldRanges(), focus: editor.getFocusedHeading() };
}
function renderNavigation(t = current()) {
  if (!t?.surface) return;
  t.surface.dataset.navigationBusy = String(noteNavigationBusy);
  const history = t.navigation;
  for (const [name, step] of [['back', -1], ['forward', 1]]) {
    const button = t.surface.querySelector(`[data-ui="note-${name}"]`), entry = history?.entries[history.index + step];
    button.disabled = noteNavigationBusy || !entry;
    button.title = entry ? `${name === 'back' ? 'Back' : 'Forward'} to ${entry.path}` : name === 'back' ? 'Back' : 'Forward';
  }
}
function restoreNavigationEntry(t, entry) {
  const editor = t.surface.querySelector('[data-ui="source"]');
  editor.setFocusRange(null); delete t.focusTitle;
  t.surface.querySelectorAll('.focus-exit').forEach(button => button.remove());
  if (entry.focus) {
    const heading = editor.findHeading(entry.focus);
    if (heading) isolateHeading(t, heading);
  }
  if (entry.revision === t.revision && entry.folds) editor.setFoldRanges(entry.folds);
  const position = Math.min(entry.position || 0, editor.value.length);
  editor.setSelectionRange(position, position);
  setMode(entry.mode || 'edit');
  editor.scrollTop = entry.scroll || 0;
  t.surface.querySelector('[data-ui="preview"]').scrollTop = entry.previewScroll || 0;
  t.documentView.syncFolds();
}
function navigateHistory(step) {
  const history = current()?.navigation, index = (history?.index ?? 0) + step;
  if (history?.entries[index]) return openLinkedNote(history.entries[index].path, undefined, active, index);
}
function renameNavigation(from, to) {
  for (const t of [...tabs.values(), ...duplicateViews.values()]) for (const entry of t.navigation?.entries || []) {
    if (entry.path === from || entry.path.startsWith(from + '/')) entry.path = to + entry.path.slice(from.length);
  }
}
async function openLinkedNote(path, line, origin, historyIndex) {
  if (view !== 'document' || active !== origin) return openNote(path, line);
  const from = current();
  if (noteNavigationBusy || path === origin && !line && historyIndex === undefined) return;
  const previous = activeDocumentID, group = layout.owner(previous)?.id, workspaceID = workspace.id;
  noteNavigationBusy = true; renderNavigation(from);
  try {
    await save(origin);
    if (workspace.id !== workspaceID || activeDocumentID !== previous || dirty(from)) return;
    const history = { entries: [...from.navigation.entries], index: from.navigation.index };
    history.entries[history.index] = navigationEntry(from);
    if (path !== origin) {
      if (tabs.has(path)) duplicateDocument(path);
      else await openNote(path);
      if (workspace.id !== workspaceID || active !== path || !group || !layout.tabs.has(previous)) return;
      const next = activeDocumentID;
      layout.move(next, group, 'center', previous);
      if (previous.startsWith('copy:')) closeDuplicate(previous);
      else await closeTab(origin);
      layout.select(next);
    }
    const target = current();
    if (historyIndex !== undefined) {
      history.index = historyIndex;
      restoreNavigationEntry(target, history.entries[history.index]);
    } else {
      if (line) {
        const pos = source.value.split('\n').slice(0, line - 1).reduce((n, s) => n + s.length + 1, 0);
        const focus = source.getFocusRange();
        if (focus && (pos < focus.from || pos > focus.to)) {
          source.setFocusRange(null); delete target.focusTitle;
          target.surface.querySelectorAll('.focus-exit').forEach(button => button.remove());
        }
        setMode('edit'); source.jumpTo(pos); syncScroll();
      }
      history.entries = history.entries.slice(0, history.index + 1);
      history.entries.push(navigationEntry(target));
      if (history.entries.length > 50) history.entries.shift();
      history.index = history.entries.length - 1;
    }
    target.navigation = history; renderNavigation(target); renderTabs();
  } finally { noteNavigationBusy = false; for (const t of [...tabs.values(), ...duplicateViews.values()]) renderNavigation(t); }
}
function hydrateImages(t = current()) {
  if (!t?.surface) return;
  for (const placeholder of t.surface.querySelectorAll('[data-org-image]')) {
    let path; try { path = relativePath(placeholder.dataset.orgImage, t.surface.dataset.path); } catch { continue; }
    call('Image', { id: workspace.id, path }).then(data => {
      if (!placeholder.isConnected) return;
      const image = document.createElement('img'); image.src = data; image.alt = placeholder.dataset.alt || path; image.loading = 'lazy'; placeholder.replaceWith(image);
    }).catch(error => { placeholder.textContent = `Image unavailable: ${error.message}`; });
  }
}
function scheduleSave(t) {
  clearTimeout(t.saveTimer);
  t.saveTimer = setTimeout(() => save(t.surface.dataset.path).catch(fail), 600);
}
async function save(path = active) {
  // Click handlers pass an Event; keyboard commands and timers pass a path.
  if (typeof path !== 'string') path = active;
  if (pendingSaves.has(path)) { await pendingSaves.get(path); return save(path); }
  const pending = saveNote(path); pendingSaves.set(path, pending);
  try { await pending; } finally { if (pendingSaves.get(path) === pending) pendingSaves.delete(path); }
}
async function saveNote(path) {
  if (movingFile) { notify('Wait for the file move to finish.'); return; }
  const t = tabs.get(path), id = workspace.id;
  if (!t || !dirty(t) || t.saving) return;
  if (t.conflict) { notify('Save a copy or reload the disk version to resolve this conflict.'); return; }
  clearTimeout(t.saveTimer);
  const buffer = t.buffer, raw = t.raw; t.saving = true; t.saveError = false; updateStatus(t);
  try {
    const note = await call('Save', { id, path, source: raw, revision: t.revision });
    if (workspace.id !== id || tabs.get(path) !== t) return;
    t.revision = note.revision; t.saved = buffer; t.conflict = false;
    if (t.buffer === buffer) { t.html = note.html; t.headings = note.headings; t.links = note.links; t.outlineSource = buffer; t.properties = note.properties; t.metadata = note.metadata; renderDocumentViews(path); }
    notify(''); await refreshData();
  } catch (err) { t.saveError = true; if (String(err).includes('changed on disk')) t.conflict = true; throw err; }
  finally { t.saving = false; renderTabs(); updateStatus(t); if (!t.saveError && !t.conflict && tabs.get(path) === t && dirty(t)) scheduleSave(t); }
}
async function closeTab(path) {
  const t = tabs.get(path); if (t?.saving) return;
  const replacement = [...duplicateViews].find(([, item]) => item.path === path);
  if (replacement) {
    const [id, other] = replacement;
    clearTimeout(t.previewTimer); clearTimeout(t.saveTimer);
    t.documentView?.dispose(); t.vi?.dispose(); t.surface.querySelector('[data-ui="source"]').dispose();
    for (const key of ['surface', 'vi', 'documentView', 'mode', 'position', 'scroll', 'previewHeading', 'navigation']) t[key] = other[key];
    layout.remove('file:' + path);
    duplicateViews.delete(id);
    t.surface.dataset.viewId = 'file:' + path;
    layout.rename(id, 'file:' + path, { title: path.split('/').pop().replace(/\.org$/i, ''), icon: 'file', dirty: dirty(t), element: t.surface });
    t.surface.querySelector('[data-ui="preview"]').renderedHTML = null;
    renderTabs(); layout.select('file:' + path);
    if (dirty(t)) scheduleSave(t);
    return;
  }
  if (dirty(t) && !await confirm('Close unsaved note?', `Discard your unsaved edits to ${path}?`, 'Discard edits')) return;
  disposeDocument(t); tabs.delete(path); layout.remove('file:' + path);
  if (!layout.tabs.size) { active = ''; view = 'agenda'; setActiveSurface(null); setView('agenda'); }
  renderTabs();
}
function disposeDocument(t) { clearTimeout(t?.previewTimer); clearTimeout(t?.saveTimer); t?.documentView?.dispose(); t?.vi?.dispose(); t?.surface?.querySelector('[data-ui="source"]')?.dispose(); }
const parentFolder = path => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
async function askDestination(title, { folder = '', name = '', directory = false, original = '', action = 'Create note' } = {}) {
  if ($('modal').open) return null;
  const folders = ['', ...workspace.files.filter(f => f.directory && !isSettingsFile(f.path) && (!directory || (f.path !== original && !f.path.startsWith(original + '/')))).map(f => f.path)].sort();
  const pending = dialog(title, `<label>${directory ? 'Folder name' : 'Note name'}<input name="name" required value="${esc(name)}" placeholder="${directory ? 'Projects' : 'Untitled'}" aria-describedby="destination-path"></label><label>${directory ? 'Parent folder' : 'Folder'}<select name="folder">${folders.map(p => `<option value="${esc(p)}" ${p === folder ? 'selected' : ''}>${esc(p || 'Workspace root')}</option>`).join('')}</select></label><output id="destination-path" class="destination-path" aria-live="polite"></output>`, action);
  const input = $('modal-body').querySelector('[name="name"]'), select = $('modal-body').querySelector('select');
  let path;
  const update = () => {
    let name = input.value.trim();
    if (!directory && name && !/\.org$/i.test(name)) name += '.org';
    path = (select.value ? select.value + '/' : '') + name;
    const error = !input.value.trim() ? 'Enter a name.' : /[\\/\x00-\x1f]/.test(name) || name === '.' || name === '..' ? 'Use a name without slashes or control characters.' : path !== original && workspace.files.some(f => f.path.toLowerCase() === path.toLowerCase()) ? 'That name already exists in this folder. Choose another name.' : '';
    input.setCustomValidity(error);
    $('destination-path').textContent = error || path;
    $('destination-path').classList.toggle('invalid', !!error);
  };
  input.addEventListener('input', update); select.addEventListener('change', update); update();
  return await pending ? path : null;
}
async function createFile(folder) {
  const id = workspace.id;
  if (!id || workspace.folderRole === 'viewer') return;
  const path = await askDestination('New note', { folder: typeof folder === 'string' ? folder : parentFolder(active) }); if (!path || id !== workspace.id) return;
  await saveAction('Create note', id, path, null, ''); workspace = await call('Status'); await refreshData(); await openNote(path);
  current()?.surface.querySelector('[data-ui="source"]').focus();
}
let openingDailyNote = false;
function defaultJournalPath() {
  return workspace.files.some(f => f.path === 'journal.org') ? 'journal.org'
    : workspace.files.find(f => !f.directory && f.path.toLowerCase() === 'journal.org')?.path || 'journal.org';
}
function journalPath() { return localStorage.getItem('org-journal-' + workspace.key) || defaultJournalPath(); }
function renderJournalSetting() {
  const select = $('journal-file'), path = journalPath();
  const files = workspace.files.filter(f => !f.directory && /\.org$/i.test(f.path) && !isSettingsFile(f.path)).map(f => f.path);
  const paths = [...new Set([defaultJournalPath(), path, ...files])].sort();
  select.replaceChildren(...paths.map(p => new Option(p, p)), new Option('Choose a new file…', ''));
  select.value = path;
  select.disabled = !workspace.id;
  select.dispatchEvent(new Event('picker-sync'));
}
listen('journal-file', 'change', async () => {
  const id = workspace.id;
  let path = $('journal-file').value;
  if (!path) {
    renderJournalSetting();
    path = await askDestination('Choose a new journal file', { folder: parentFolder(journalPath()), action: 'Use for journal' });
    if (!path || workspace.id !== id) return;
    if (path.split('/').some(part => part.startsWith('.')) || isSettingsFile(path)) { notify('Choose a regular Org file for the journal.'); return; }
  }
  localStorage.setItem('org-journal-' + workspace.key, path);
  renderJournalSetting();
});
function moveJournalPath(from, to) {
  const path = journalPath();
  if (path === from || path.startsWith(from + '/')) localStorage.setItem('org-journal-' + workspace.key, to + path.slice(from.length));
}
async function openDailyNote() {
  const id = workspace.id, date = new Date();
  if (!id || workspace.folderRole === 'viewer' || openingDailyNote) return;
  openingDailyNote = true;
  try {
    const path = journalPath(), file = workspace.files.find(f => f.path === path);
    if (!file && !tabs.has(path)) {
      await saveAction('Create journal', id, path, null, dailyNoteTarget('', date).insert);
      const status = await call('Status');
      if (id !== workspace.id || status.id !== id) return;
      workspace = status;
      await refreshData();
    }
    if (id !== workspace.id) return;
    await openNote(path);
    if (id !== workspace.id || active !== path || view !== 'document') return;
    current().surface.querySelector('.focus-exit')?.click();
    setMode('edit');
    const { at, insert, cursor } = dailyNoteTarget(source.value, date);
    if (insert) replaceSelection(source, insert, at, at);
    source.jumpTo(cursor); source.focus();
  } finally { openingDailyNote = false; }
}
async function createFolder(folder) {
  const id = workspace.id;
  if (!id) return;
  const path = await askDestination('New folder', { folder: typeof folder === 'string' ? folder : parentFolder(active), directory: true, action: 'Create folder' });
  if (!path || id !== workspace.id) return;
  await call('Mkdir', { id, path }); workspace = await call('Status'); renderTree();
  for (const el of $('tree').querySelectorAll('details')) if (el.dataset.path === path || path.startsWith(el.dataset.path + '/')) el.open = true;
  notify(`Created ${path}`);
}
async function saveCopy() {
  const t = current(); if (!t) return;
  const id = workspace.id;
  const path = await askDestination('Save a separate copy', { folder: parentFolder(t.path), name: t.path.split('/').pop().replace(/\.org$/i, '-conflict'), action: 'Save copy' }); if (!path || id !== workspace.id) return;
  await saveAction('Save note copy', id, path, null, t.raw); workspace = await call('Status'); await refreshData(); await openNote(path);
}
function fileActions(event) { showFileMenu(active, event?.currentTarget || $('file-actions'), true); }
function changePresentation() {
  const t = current();
  setMode('edit');
  t.rawSource = !t.rawSource;
  source.setRawSource(t.rawSource);
  source.focus();
}
function showFileMenu(path, anchor, documentActions = false) {
  const fold = async action => { if (active !== path || view !== 'document') await openNote(path); headingFoldCommand(action); };
  const duplicate = async edge => { if (!tabs.has(path)) await openNote(path); duplicateDocument(path, edge); };
  const folding = current()?.rawSource && mode === 'edit' ? [] : [['Fold all', () => fold('fold-all')], ['Unfold all', () => fold('unfold-all')]];
  if (workspace.folderRole === 'viewer') return showActionMenu(anchor, 'File actions', [
    ...folding, ['Open in new tab', () => duplicate()], ['Split right', () => duplicate('right')], ['Split down', () => duplicate('bottom')],
  ]);
  showActionMenu(anchor, 'File actions', [...(documentActions ? [[current()?.rawSource ? 'Use formatted editor' : 'Show Org source', changePresentation], ...folding, ['Open in new tab', () => duplicate()], ['Split right', () => duplicate('right')], ['Split down', () => duplicate('bottom')]] : []), ['File metadata…', async () => { if (active !== path || view !== 'document') await openNote(path); await fileMetadata(); }], ['Rename or move…', () => fileAction(path, 'rename')], ['Save a copy…', () => fileAction(path, 'copy')], ['Delete file…', () => fileAction(path, 'delete')]]);
}
async function fileAction(path, action) {
  const t = tabs.get(path), id = workspace.id;
  if (action === 'copy') {
    const note = t || await call('Read', { id, path });
    const to = await askDestination('Save a copy', { folder: parentFolder(path), name: path.split('/').pop().replace(/\.org$/i, '-copy'), action: 'Save copy' }); if (!to || id !== workspace.id) return;
    await saveAction('Copy note', id, to, null, t ? t.raw : note.source); workspace = await call('Status'); await refreshData(); return;
  }
  if (dirty(t) || t?.saving) { notify('Save your edits before renaming or deleting this file.'); return; }
  if (action === 'rename') {
    const to = await askDestination('Rename or move note', { folder: parentFolder(path), name: path.split('/').pop().replace(/\.org$/i, ''), original: path, action: 'Save changes' }); if (!to || to === path) return;
    if (id !== workspace.id || dirty(t) || t?.saving) return;
    await call('Rename', { id, path, to });
    moveJournalPath(path, to);
    renameNavigation(path, to);
    if (t) { tabs.delete(path); t.path = to; tabs.set(to, t); if (active === path) active = to; renderTabs(); if (view === 'document') showDocument(); }
  } else {
    const note = t || await call('Read', { id, path });
    const warning = document.body.dataset.cloudStatus ? `Remove ${path} from all connected devices? Earlier revisions stay in history.` : `${path} will be permanently removed from disk.`;
    if (!await confirm('Delete note?', warning, 'Delete note')) return;
    if (id !== workspace.id || dirty(t) || t?.saving) return;
    await actionHistory.perform('Delete note', async record => {
      checkActionTarget(id, path);
      const before = { revision: note.revision, source: t ? t.raw : note.source };
      await call('Remove', { id, path, revision: note.revision });
      record(path, before, null);
    });
    discardRemovedTab(path);
  }
  workspace = await call('Status'); await refreshData(); renderTree();
}
function discardRemovedTab(path) {
  const t = tabs.get(path);
  if (!t || dirty(t) || t.saving) return;
  for (const [key, copy] of duplicateViews) if (copy.path === path) closeDuplicate(key);
  disposeDocument(t); tabs.delete(path); layout.remove('file:' + path);
  if (!layout.tabs.size) { active = ''; setActiveSurface(null); setView('agenda'); }
}
function folderActions(path, anchor) {
  showActionMenu(anchor, 'Folder actions', [['New note…', () => createFile(path)], ['New subfolder…', () => createFolder(path)], ['Rename or move…', () => folderAction(path, 'rename')], ['Delete empty folder…', () => folderAction(path, 'delete')]]);
}
async function folderAction(path, action) {
  const id = workspace.id;
  if ([...tabs].some(([p,t]) => p.startsWith(path + '/') && (dirty(t) || t.saving))) { notify('Save edits in this folder before moving it.'); return; }
  if (action === 'rename') {
    const to = await askDestination('Rename or move folder', { folder: parentFolder(path), name: path.split('/').pop(), directory: true, original: path, action: 'Save changes' }); if (!to || to === path) return;
    if (id !== workspace.id || [...tabs].some(([p,t]) => p.startsWith(path + '/') && (dirty(t) || t.saving))) return;
    await call('Rename', { id, path, to });
    moveJournalPath(path, to);
    renameNavigation(path, to);
    for (const [p,t] of [...tabs]) if (p.startsWith(path + '/')) { const next = to + p.slice(path.length); tabs.delete(p); t.path = next; tabs.set(next,t); if (active === p) active = next; }
    renderTabs(); if (view === 'document') showDocument();
  } else if (await confirm('Delete empty folder?', `Remove ${path}? Folders containing files will not be deleted.`, 'Delete folder')) {
    if (id !== workspace.id) return;
    await call('Remove', { id, path, revision: '' });
  }
  workspace = await call('Status'); await refreshData();
}

const agendaQuery = createAgendaQuery($('agenda-query-builder'), renderAgenda, {
  read: () => ({ range: agendaFilter, text: $('agenda-query').value, kind: $('kind-filter').value }),
  apply: query => { agendaFilter = query.range; agendaDate = ''; $('agenda-query').value = query.text; $('kind-filter').value = query.kind; },
});
const agendaBasics = document.createElement('div');
agendaBasics.className = 'query-agenda-basics';
agendaBasics.append($('agenda-query').closest('.agenda-query-input'));
$('agenda-query-builder').querySelector('.query-header').after(agendaBasics);
let calendarQueryContext = { range: 'all', text: '', kind: '' };
const calendarQuery = createAgendaQuery($('calendar-query-builder'), renderCalendar, {
  defaultRange: 'all',
  read: () => calendarQueryContext,
  apply: query => { calendarQueryContext = { range: query.range, text: query.text, kind: query.kind }; },
});
$('calendar-query-builder').querySelector('[data-saved-view]').id = 'calendar-view';
$('calendar-query-builder').querySelector('.query-header strong').textContent = 'Filter calendar';
$('calendar-query-builder').querySelector('.query-popup').setAttribute('aria-label', 'Calendar filters');
// A compact pane uses a native picker for the same choices. Route selections
// through the buttons so keyboard, saved views and date navigation stay in sync.
function compactPlannerView(group, attribute) {
  const select = document.createElement('select');
  select.className = 'planner-view-select';
  select.setAttribute('aria-label', group.getAttribute('aria-label'));
  select.dataset.native = 'true';
  const buttons = [...group.querySelectorAll('button')];
  for (const button of buttons) select.add(new Option(button.textContent, button.dataset[attribute]));
  select.onchange = () => buttons[select.selectedIndex].click();
  group.after(select);
  return select;
}
const compactAgendaRange = compactPlannerView($('agenda-filters'), 'filter');
const compactCalendarMode = compactPlannerView($('calendar-modes'), 'calendar');
function agendaMatches(e) {
  const q = $('agenda-query').value.trim().toLowerCase(), kind = $('kind-filter').value;
  return agendaQuery.matches(e) && (!kind || kind === e.stamp.kind) && (!q || [e.path, e.title, e.state, ...e.tags, ...(e.fileTags || [])].join(' ').toLowerCase().includes(q));
}
// Stable defaults and workspace-local overrides; colors never modify Org source.
function tagOverrides() {
  try { return JSON.parse(localStorage.getItem('org-tag-colors-' + workspace.key) || '{}') || {}; } catch { return {}; }
}
function tagColor(name) {
  const saved = tagOverrides()[name];
  return tagPalette.some(([,color]) => color === saved) ? saved : defaultTagColor(name);
}
function entryColorStyle(e) {
  const tag = e.tags[0] || e.fileTags?.[0];
  return tag ? `style="--tag-color:${tagColor(tag)}" data-color-tag="${esc(tag)}"` : '';
}
function entryHTML(e) {
  const index = entryIndices.get(e);
  const undo = agendaRepeatUndo.get(e.path);
  const canReopen = e.stamp.kind === 'completed' && undo?.id === workspace.id && undo.revision === e.revision && undo.line === e.line &&
    undo.dates.some(st => st.date === e.stamp.date && st.time === e.stamp.time);
  const clock = e.done || e.projected ? '' : `<button class="icon-button task-clock" data-clock="${index}" aria-pressed="${!!e.clock}" aria-label="${e.clock ? 'Clock out of' : 'Clock in to'} ${esc(e.title)}" title="${e.clock ? 'Clock out' : 'Clock in'}">${icon(e.clock ? 'clock-stop' : 'clock')}</button>`;
  const actions = `<div class="agenda-row-actions">${clock}<button class="icon-button agenda-edit" data-edit-task="${index}" aria-label="Edit task: ${esc(e.title)}" title="Edit task">${icon('pencil')}</button></div>`;
  const time = formatTimeRange(e.stamp.time, e.stamp.endTime, $('calendar-time-format').value);
  const overdue = !e.done && e.stamp.date && e.stamp.date < today() && ['scheduled', 'deadline'].includes(e.stamp.kind);
  const when = overdue ? civil(e.stamp.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(e.stamp.date.slice(0, 4) !== today().slice(0, 4) ? { year: 'numeric' } : {}) }) : time || (e.stamp.date ? 'All day' : 'No date');
  const kind = { scheduled: 'Scheduled', deadline: 'Deadline', event: 'Event', timestamp: 'Event', todo: 'Unscheduled', completed: 'Completed' }[e.stamp.kind] || e.stamp.kind;
  const detail = [overdue && time, kind, e.projected && 'Projected', e.stamp.repeater].filter(Boolean).join(' · ');
  const tags = [...new Set([...e.tags, ...(e.fileTags || [])])].slice(0, 2).map(t => `<span class="entry-tag" style="--tag-color:${tagColor(t)}">${esc(t)}</span>`).join('');
  const priority = e.priority ? `<span class="priority priority-${esc(e.priority.toLowerCase())}" title="Priority ${esc(e.priority)}">[${esc(e.priority)}]</span>` : '';
  return `<div data-key="${esc(e.path+':'+e.line+':'+e.stamp.kind+':'+e.stamp.date+':'+e.stamp.time)}" class="agenda-row ${e.done ? 'completed' : ''} ${e.projected ? 'projected' : ''}">${e.state ? (e.stamp.kind === 'completed' && !canReopen) || e.projected ? `<span class="task-state ${e.done ? 'org-done' : 'org-todo'}" title="${esc(e.state)}"><span>${esc(e.state)}</span></span>` : `<button class="agenda-complete task-state ${e.done ? 'org-done' : 'org-todo'}" data-complete="${index}" title="${esc(e.state)}" aria-label="${e.done ? 'Reopen' : 'Mark'} ${esc(e.title)}${e.done ? '' : ' as done'}"><span>${esc(e.state)}</span></button>` : ''}<div role="group" tabindex="0" aria-label="Open task: ${esc(e.title)}" title="${esc(e.title)}" class="agenda-entry ${esc(e.stamp.kind)} ${overdue ? 'is-overdue' : ''}" ${entryColorStyle(e)} data-open="${esc(e.path)}" data-line="${e.line}"><span class="entry-main"><span class="entry-title">${priority}<strong>${taskTitleHTML(e.title, e.path)}</strong></span><span class="entry-meta"><small class="entry-source" title="${esc(e.path)}">${esc(e.path)}</small>${tags}</span></span><span class="entry-date"><span class="entry-when">${esc(when)}</span><small>${esc(detail)}</small></span></div>${actions}</div>`;
}
async function editAgendaTask(item) {
  if (!item) return;
  const id = workspace.id, path = item.path;
  const busy = () => dirty(tabs.get(path)) || tabs.get(path)?.saving;
  if (busy()) { notify('Save your open edits before editing this task.'); return; }
  const note = await call('Read', { id, path });
  if (note.revision !== item.revision) { await refresh(); notify('This task changed. Please try again.'); return; }
  const heading = note.headings.find(h => h.line === item.line);
  if (!heading) return;
  const stamp = heading.dates.find(st => st.active && st.kind === item.stamp.kind) || heading.dates.find(st => ['scheduled', 'deadline'].includes(st.kind));
  const data = await taskDialog(dialog, { editing: true, title: heading.title, path, date: stamp?.date || '', time: stamp?.time || '', endTime: stamp?.endTime || '', repeater: stamp?.repeater || '', kind: stamp?.kind || 'scheduled' });
  if (!data || workspace.id !== id) return;
  if (busy()) { notify('The open note has edits. Save them before editing this task.'); return; }
  const changed = await call('Edit', { source: note.source, line: heading.line, operation: data.deleteHeading ? 'delete-heading' : 'task', value: data.deleteHeading ? '' : JSON.stringify({ ...taskValues(data), previousKind: stamp?.kind }) });
  if (busy() || workspace.id !== id) return;
  await saveAction(data.deleteHeading ? 'Delete task' : 'Edit task', id, path, note, changed);
  await refresh();
}
function runningClocks() { return [...new Map(entries.filter(e => e.clock).map(e => [e.path + ':' + e.line, e])).values()]; }
let clockBusy = false;
async function clockEntry(item) {
  if (clockBusy) return;
  clockBusy = true;
  try { await clockEntryTransaction(item); } finally { clockBusy = false; }
}
async function clockEntryTransaction(item) {
  if (!item || item.projected || item.stamp.kind === 'completed') return;
  const id = workspace.id;
  const targets = item.clock ? [item] : [...runningClocks(), item];
  for (const entry of targets) if (dirty(tabs.get(entry.path)) || tabs.get(entry.path)?.saving) { notify('Wait for edits to save before changing clocks.'); return; }
  try {
    await actionHistory.perform(item.clock ? 'Stop clock' : 'Start clock', async record => {
      // Stage the edits before writing. Edit bottom-up so an inserted clock
      // drawer cannot shift the line of another target in the same note.
      const notes = new Map();
      for (const entry of targets.sort((a,b) => b.line - a.line)) {
        checkActionTarget(id, entry.path);
        if (!notes.has(entry.path)) {
          const note = await call('Read', { id, path: entry.path });
          notes.set(entry.path, { note, source: note.source });
        }
        const edit = notes.get(entry.path), heading = edit.note.headings.find(h => h.line === entry.line);
        if (!heading || heading.title !== entry.title || (entry.revision && entry.revision !== edit.note.revision)) throw new Error('Task changed. Try again.');
        edit.source = await call('Edit', { source: edit.source, line: entry.line, operation: entry.clock ? 'clock-out' : 'clock-in' });
      }
      for (const [path, { note, source }] of notes) {
        checkActionTarget(id, path);
        const saved = await call('Save', { id, path, revision: note.revision, source });
        record(path, note, saved);
      }
    });
  } finally { await refresh(); }
}
async function clockHeading() {
  const t = current(); if (!t) return;
  const line = source.value.slice(0, source.selectionStart).split('\n').length;
  const heading = t.headings.filter(h => h.line <= line).at(-1);
  if (heading) await clockEntry({ ...heading, path: active });
}
function renderClocks() {
  const clocks = runningClocks();
  const text = clocks.map(e => `${e.title} · since ${formatTime(e.clock.slice(-6, -1), $('calendar-time-format').value)}`).join(' · ');
  for (const t of [...tabs.values(), ...duplicateViews.values()]) { const slot = t.surface?.querySelector('[data-ui="note-clock"]'); if (slot) { slot.textContent = text; slot.hidden = !clocks.length; } }
}
async function completeAgendaEntry(item) {
  if (!item || item.projected) return;
  if (item.stamp.kind === 'completed') {
    const undo = agendaRepeatUndo.get(item.path);
    if (undo?.revision === item.revision && undo.line === item.line) await undoAgendaRepeat(undo);
    return;
  }
  if (dirty(tabs.get(item.path)) || tabs.get(item.path)?.saving) { notify('Save your edits before completing this task.'); return; }
  const id = workspace.id;
  const note = await call('Read', { id, path: item.path });
  if (note.revision !== item.revision) { await refresh(); notify('This task changed. Please try again.'); return; }
  const source = await call('Edit', { source: note.source, line: item.line, operation: 'complete' });
  const saved = await saveAction(item.done ? 'Reopen task' : 'Complete task', id, item.path, note, source);
  const dates = note.headings.find(h => h.line === item.line)?.dates.filter(st => st.repeater && ['scheduled', 'deadline'].includes(st.kind)) || [];
  const undo = { id, path: item.path, line: item.line, revision: saved.revision, before: note.source, dates };
  if (!item.done && dates.length) agendaRepeatUndo.set(item.path, undo);
  else agendaRepeatUndo.delete(item.path);
  await refresh();
  if (!item.done && dates.length && workspace.id === id) {
    notify('Occurrence completed. ');
    const button = document.createElement('button');
    button.textContent = 'Undo';
    button.onclick = run(async event => { event.stopPropagation(); await undoAgendaRepeat(undo); });
    $('notice').append(button);
  } else notify(item.done ? 'Task reopened.' : 'Task completed.');
}
async function undoAgendaRepeat(undo) {
  if (undo.id !== workspace.id || agendaRepeatUndo.get(undo.path) !== undo) return;
  if (dirty(tabs.get(undo.path)) || tabs.get(undo.path)?.saving) { notify('Save your edits before reopening this occurrence.'); return; }
  const note = await call('Read', { id: undo.id, path: undo.path });
  if (note.revision !== undo.revision) { notify('Task changed. Try again.'); return; }
  await saveAction('Reopen occurrence', undo.id, undo.path, note, undo.before);
  agendaRepeatUndo.delete(undo.path);
  await refresh(); notify('Occurrence reopened.');
}
function renderAgenda() {
  if (updateOccurrences()) renderCalendar();
  agendaQuery.update(entries, workspace.key);
  const selectedDay = agendaDate || today();
  $('today-label').textContent = dateLabel(agendaFilter === 'today' ? selectedDay : today());
  document.querySelectorAll('[data-filter]').forEach(b => {
    const active = b.dataset.filter === agendaFilter;
    b.classList.toggle('active', active); b.setAttribute('aria-pressed', String(active));
  });
  $('agenda-count').title = `${$('agenda-count').textContent || 0} open entries today`;
  compactAgendaRange.value = agendaFilter;
  const now = today(); const groups = new Map();
  const horizon = civil(now); horizon.setDate(horizon.getDate() + 90);
  for (const e of entries.filter(agendaMatches)) {
    const d = e.stamp.date;
    if (e.projected && agendaFilter !== 'today' && d > dateKey(horizon)) continue;
    if (agendaFilter === 'today' && d !== selectedDay && !(selectedDay === now && !e.done && d && d < now && ['scheduled', 'deadline'].includes(e.stamp.kind))) continue;
    if (agendaFilter === 'upcoming' && (!d || d < now)) continue;
    if (agendaFilter === 'overdue' && !(!e.done && d && d < now && ['scheduled', 'deadline'].includes(e.stamp.kind))) continue;
    const key = !d ? 'Unscheduled' : !(agendaFilter === 'today' && selectedDay !== now) && !e.done && d < now && ['scheduled', 'deadline'].includes(e.stamp.kind) ? 'Overdue' : d === now ? 'Today' : dateLabel(d);
    if (!groups.has(key)) groups.set(key, []); groups.get(key).push(e);
  }
  // Keep the date sections and use their existing time order to break ties.
  const byPriority = (a, b) => Number(!a.priority) - Number(!b.priority) || (a.priority || '').localeCompare(b.priority || '');
  const priorityRows = items => items.sort(byPriority).map(entryHTML).join('');
  const viewer = workspace.folderRole === 'viewer';
  const firstNote = document.body.dataset.cloudStatus && !viewer && !workspace.files.some(f => !f.directory && !isSettingsFile(f.path));
  const placeholder = firstNote
    ? `<div class="empty first-note"><strong>${esc(workspace.name)} is ready</strong><p>Notes are encrypted in this tab and saved automatically.</p><button class="primary" data-first-note>Create your first note</button></div>`
    : empty('No tasks in this view', entries.length ? 'Try another day or adjust your search and filters.' : viewer ? '' : 'Create a task to start planning your day.');
  const html = [...groups].map(([label, items]) => `<section data-key="${esc(label)}" class="agenda-group ${label === 'Overdue' ? 'overdue' : ''}"><h2>${esc(label)} <small>${items.length}</small></h2>${priorityRows(items)}</section>`).join('') || placeholder;
  const clocks = runningClocks();
  patchHTML($('agenda-list'), (clocks.length ? `<section data-key="clocked" class="agenda-group clocked"><h2>Clocked</h2>${priorityRows(clocks)}</section>` : '') + html);
  for (const button of $('agenda-list').querySelectorAll('.agenda-complete')) button.disabled = viewer;
  renderClocks();
}
function calendarMatches(e) {
  const query = calendarQueryContext;
  const date = e.stamp.date, overdue = !e.done && date && date < today() && ['scheduled', 'deadline'].includes(e.stamp.kind);
  if (query.range === 'today' && date !== today() && !overdue) return false;
  if (query.range === 'upcoming' && (!date || date < today())) return false;
  if (query.range === 'overdue' && !overdue) return false;
  const text = [e.path, e.title, e.state, ...e.tags, ...(e.fileTags || [])].join(' ').toLowerCase();
  return calendarQuery.matches(e) && (!query.kind || query.kind === e.stamp.kind) && text.includes(query.text.trim().toLowerCase());
}
function dayEntries(key) { return entries.filter(e => calendarMatches(e) && e.stamp.date && e.stamp.date <= key && (e.stamp.endDate || e.stamp.date) >= key); }
function monthEntry(e) {
  const format = $('calendar-time-format').value;
  return `<div class="calendar-item" data-key="${esc(e.path+':'+e.line+':'+e.stamp.kind+':'+e.stamp.date+':'+e.stamp.time)}"><div role="group" tabindex="0" aria-label="Open task: ${esc(calendarEventLabel(e, format))}" class="calendar-event ${esc(e.stamp.kind)} ${e.done ? 'completed' : ''} ${e.clock ? 'is-clocked' : ''}" ${entryColorStyle(e)} draggable="${!e.projected && !e.stamp.repeater && !e.stamp.endDate}" data-entry="${entryIndices.get(e)}" data-open="${esc(e.path)}" data-line="${e.line}" title="${esc(calendarEventLabel(e, format))}">${calendarEventHTML(e, format)}</div></div>`;
}
function monthGrid(year, month) {
  const first = new Date(year, month, 1, 12), start = new Date(first); start.setDate(1 - (first.getDay() + 6) % 7);
  let html = '<div class="month-grid">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="weekday">${d}</div>`).join('');
  const weeks = Math.ceil(((first.getDay() + 6) % 7 + new Date(year, month + 1, 0).getDate()) / 7);
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i); const key = dateKey(d);
    const label = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    const items = dayEntries(key);
    const shown = $('calendar').classList.contains('reading') ? items : items.slice(0, 3);
    html += `<div data-key="${key}" class="calendar-cell ${d.getMonth() !== month ? 'outside' : ''} ${key === today() ? 'is-today' : ''}" data-drop-date="${key}"><button class="day-number" data-capture="${key}" ${key === today() ? 'aria-current="date"' : ''} aria-label="Create task on ${esc(label)}" title="Create task on ${esc(label)}">${d.getDate()}</button>${shown.map(monthEntry).join('')}${items.length > shown.length ? `<button class="calendar-more" data-day="${key}" aria-label="Show all ${items.length} entries on ${esc(label)}">+${items.length - shown.length} more</button>` : ''}</div>`;
  }
  return html + '</div>';
}
function setCalendarGrid(html) {
  const grid = $('calendar-grid');
  if (grid.renderedHTML === html) return;
  patchHTML(grid, html);
  if (workspace.folderRole === 'viewer') {
    for (const button of grid.querySelectorAll('button[data-capture]')) button.disabled = true;
  }
  if (!$('calendar').classList.contains('reading')) return;
  for (const button of grid.querySelectorAll('button')) button.disabled = workspace.folderRole === 'viewer' || !button.matches('.time-slot, .time-day-header');
  for (const target of grid.querySelectorAll('[tabindex], a')) target.tabIndex = -1;
}
function renderCalendar() {
  if (updateOccurrences()) renderAgenda();
  calendarQuery.update(entries, workspace.key);
  document.querySelectorAll('[data-calendar]').forEach(b => { b.classList.toggle('active', b.dataset.calendar === calendarMode); b.setAttribute('aria-pressed', String(b.dataset.calendar === calendarMode)); });
  compactCalendarMode.value = calendarMode;
  const y = calendarDate.getFullYear(), m = calendarDate.getMonth();
  const start = new Date(calendarDate), end = new Date(calendarDate);
  if (calendarMode === 'week') { start.setDate(start.getDate() - (start.getDay() + 6) % 7); end.setTime(start.getTime()); end.setDate(end.getDate() + 6); }
  if (calendarMode === 'month') { start.setDate(1); end.setMonth(m + 1, 0); }
  if (calendarMode === 'year') { start.setMonth(0, 1); end.setMonth(11, 31); }
  const visible = entries.filter(e => calendarMatches(e) && e.stamp.date && e.stamp.date <= dateKey(end) && (e.stamp.endDate || e.stamp.date) >= dateKey(start));
  const previousMode = $('calendar').dataset.mode;
  if (previousMode !== calendarMode || $('calendar').dataset.period !== dateKey(start)) $('calendar').dataset.revealDay = dateKey(calendarDate);
  $('calendar').dataset.mode = calendarMode;
  $('calendar').dataset.period = dateKey(start);
  if (previousMode !== calendarMode && !(previousMode === 'week' && calendarMode === 'day' || previousMode === 'day' && calendarMode === 'week')) {
    $('calendar-grid').scrollTop = 0; $('calendar-grid').scrollLeft = 0;
  }
  $('calendar-title').textContent = calendarMode === 'year' ? String(y) : calendarMode === 'day' ? dateLabel(dateKey(calendarDate)) : calendarMode === 'week' ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).formatRange(start, end) : calendarDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  requestAnimationFrame(updateCalendarOverflow);
  for (const [id, label] of [['calendar-prev', 'Previous'], ['calendar-next', 'Next']]) {
    $(id).title = `${label} ${calendarMode}`; $(id).setAttribute('aria-label', $(id).title);
  }
  if (calendarMode === 'month') { setCalendarGrid(monthGrid(y, m)); return; }
  if (calendarMode === 'year') {
    let html = '<div class="year-grid">';
    for (let month = 0; month < 12; month++) {
      const first = new Date(y, month, 1, 12), blank = (first.getDay() + 6) % 7;
      const monthLabel = first.toLocaleDateString(undefined, { month: 'long' });
      html += `<section class="mini-month"><h3><button data-month="${month}" aria-label="Open ${esc(monthLabel)} ${y}">${esc(monthLabel)}${icon('right')}</button></h3><div class="mini-grid">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span class="mini-weekday" aria-hidden="true">${d}</span>`).join('')}${'<span></span>'.repeat(blank)}`;
      for (let d = 1; d <= new Date(y, month + 1, 0).getDate(); d++) {
        const day = new Date(y, month, d, 12), key = dateKey(day), count = dayEntries(key).length;
        const label = day.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
        html += `<button data-day="${key}" class="${count ? 'has-events' : ''} ${key === today() ? 'is-today' : ''}" ${key === today() ? 'aria-current="date"' : ''} aria-label="${esc(label)} · ${count} ${count === 1 ? 'entry' : 'entries'}" title="${count} ${count === 1 ? 'entry' : 'entries'}">${d}</button>`;
      }
      html += '</div></section>';
    }
    setCalendarGrid(html + '</div>'); return;
  }
  setCalendarGrid(timeGrid(start, calendarMode === 'week' ? 7 : 1, entries.filter(calendarMatches), entryColorStyle, e => entryIndices.get(e), $('calendar-time-format').value, !$('calendar').classList.contains('reading') && localStorage.getItem('orbitalnote-calendar-all-day-collapsed') === 'true'));
  updateNowLine($('calendar-grid'), $('calendar-time-format').value);
  if (!['day', 'week'].includes(previousMode)) {
    const firstHour = visible.reduce((hour, e) => e.stamp.time && !e.stamp.endDate ? Math.min(hour, Number(e.stamp.time.slice(0, 2)) * 60) : hour, 8 * 60);
    $('calendar-grid').scrollTop = Math.max(0, firstHour - 12);
  }
}
function shiftCalendar(delta) {
  if (calendarMode === 'month') calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + delta, 1, 12);
  else if (calendarMode === 'year') calendarDate = new Date(calendarDate.getFullYear() + delta, 0, 1, 12);
  else calendarDate.setDate(calendarDate.getDate() + delta * (calendarMode === 'week' ? 7 : 1));
  renderCalendar();
}
async function capture(date = today(), time = '', endTime = '') {
  if (workspace.folderRole === 'viewer') return;
  const id = workspace.id;
  const rank = path => tabs.has(path) ? [...tabs.keys()].indexOf(path) : recent.includes(path) ? tabs.size + recent.indexOf(path) : 10000;
  const files = workspace.files.filter(f => !f.directory && !isSettingsFile(f.path)).map(f => ({ ...f, label: tabs.has(f.path) ? 'Open' : recent.includes(f.path) ? 'Recent' : '' })).sort((a,b) => rank(a.path) - rank(b.path) || a.path.localeCompare(b.path));
  const memoryKey = 'org-task-destination-' + workspace.key;
  let remembered;
  try { remembered = JSON.parse(localStorage.getItem(memoryKey) || '{}').path; } catch {}
  const data = await taskDialog(dialog, { date, time, endTime, files, memoryKey, readNote: path => call('Read', { id, path }), path: files.some(f => f.path === remembered) ? remembered : files[0]?.path || 'inbox.org' });
  if (!data) return;
  if (workspace.id !== id) return;
  const path = data.get('path').trim();
  if (isSettingsFile(path)) { notify('Choose a note rather than the shared settings file.'); return; }
  if (dirty(tabs.get(path)) || tabs.get(path)?.saving) { notify('Save your open edits to this file before capturing a task into it.'); return; }
  let note = { source: '', revision: '' };
  if (workspace.files.some(f => f.path === path)) note = await call('Read', { id: workspace.id, path });
  const eol = note.source.includes('\r\n') ? '\r\n' : '\n';
   if (data.get('parentLine')) {
     if (note.revision !== data.get('parentRevision')) { notify('The parent file changed. Reopen New task to choose its current heading.'); return; }
   }
   const { at, level } = taskInsertion(note.source, note.headings || [], data.get('parentLine'), data.get('insertionPosition'));
  const prefix = note.source.slice(0, at), separator = prefix && !prefix.endsWith('\n') ? eol : '';
  const addition = `${separator}${'*'.repeat(level)} ${data.get('title').trim()}${eol}`;
  const source = prefix + addition + note.source.slice(at), line = (prefix + separator).split('\n').length;
  const updatedSource = await call('Edit', { source, line, operation: 'task', value: JSON.stringify(taskValues(data)) });
  const saved = await saveAction('Create task', id, path, note, updatedSource);
  const tab = tabs.get(path);
  if (tab) { if (dirty(tab) || tab.saving) tab.conflict = true; else { const updated = tabFrom(saved, tab); tabs.set(path, updated); renderDocumentViews(path); } }
  const previous = recent.indexOf(path); if (previous >= 0) recent.splice(previous, 1); recent.unshift(path);
  localStorage.setItem('org-recent-' + workspace.key, JSON.stringify(recent.slice(0, 30)));
  renderTabs();
  workspace = await call('Status'); await refreshData();
  notify(`Task saved to ${path}.`);
}
function taskValues(data) { return { title: data.get('title').trim(), date: data.get('date'), time: data.get('time'), endTime: data.get('endTime'), kind: data.get('kind'), repeater: data.get('repeater').trim() }; }
async function newTaskAtCursor() {
  const t = current(); if (!t) return;
  const editor = source, path = active, before = t.buffer, at = editor.selectionStart;
  const data = await taskDialog(dialog, { path, inDocument: true });
  if (!data) return;
  if (current() !== t || t.buffer !== before) { notify('The note changed. Please try again.'); return; }
  const prefix = at && before[at - 1] !== '\n' ? '\n' : '';
  const inserted = before.slice(0, at) + prefix + '* New task\n' + before.slice(at);
  const line = (before.slice(0, at) + prefix).split('\n').length;
  const changed = await call('Edit', { source: inserted, line, operation: 'task', value: JSON.stringify(taskValues(data)) });
  if (current() !== t || t.buffer !== before) return;
  setMode('edit'); applySource(editor, before, changed);
  editor.jumpTo(at + prefix.length); editor.focus();
}
function applySource(editor, before, after) {
  if (before === after) return;
  let start = 0, end = before.length, changedEnd = after.length;
  while (start < end && start < changedEnd && before[start] === after[start]) start++;
  while (end > start && changedEnd > start && before[end - 1] === after[changedEnd - 1]) { end--; changedEnd--; }
  replaceSelection(editor, after.slice(start, changedEnd), start, end);
}
async function toggleEditorTask(path, t, editor, before, line) {
  const undo = editorRepeatUndo.get(editor);
  if (undo?.path === path && undo.line === line && undo.after === before && undo.day === today()) {
    applySource(editor, before, undo.before);
    editorRepeatUndo.delete(editor);
    notify('Occurrence reopened.');
    return;
  }
  const after = await call('Edit', { source: before, line, operation: 'complete' });
  if (!liveDocument(path, t) || t.buffer !== before) return;
  applySource(editor, before, after);
  // Repeaters advance planning dates while keeping the heading's TODO state.
  if (after !== before && before.split('\n')[line - 1] === after.split('\n')[line - 1]) {
    editorRepeatUndo.set(editor, { path, line, before, after, day: today() });
    notify('Occurrence completed. Click the task badge again to undo.');
  } else editorRepeatUndo.delete(editor);
}
async function editTaskAtCursor(kindOverride, targetLine) {
  const t = current(), editor = source, path = active, buffer = t.buffer;
  const line = targetLine ?? buffer.slice(0, editor.selectionStart).split('\n').length;
  const doc = await call('Preview', { source: buffer });
  const heading = doc.headings.filter(h => h.line <= line).at(-1);
  if (!heading) { notify('Place the cursor inside a heading to create a task.'); return; }
  let title = buffer.split('\n')[heading.line - 1].replace(/^\*+\s+/, '');
  if (heading.state && title.startsWith(heading.state + ' ')) title = title.slice(heading.state.length + 1);
  title = title.replace(/^\[#[^\]]+\]\s+/, '').replace(/\s+:[\w@#%:]+:\s*$/, '');
  const editableStamp = st => st.active && ['event', 'scheduled', 'deadline'].includes(st.kind);
  const stamp = heading.dates.find(st => editableStamp(st) && (!kindOverride || st.kind === kindOverride));
  const data = await taskDialog(dialog, { editing: true, title, path, date: stamp?.date || (kindOverride ? today() : ''), time: stamp?.time || '', endTime: stamp?.endTime || '', repeater: stamp?.repeater || '', kind: kindOverride || stamp?.kind || 'scheduled' });
  if (!data) return;
  if (!liveDocument(path, t) || t.buffer !== buffer) { notify('This heading changed while the task dialog was open. Please try again.'); return; }
  const changed = await call('Edit', { source: buffer, line: heading.line, operation: data.deleteHeading ? 'delete-heading' : 'task', value: data.deleteHeading ? '' : JSON.stringify({ ...taskValues(data), previousKind: stamp?.kind }) });
  if (!liveDocument(path, t) || t.buffer !== buffer) return;
  applySource(editor, buffer, changed);
}
async function search() {
  const seq = ++searchSequence, query = $('search-input').value, id = workspace.id;
  const results = await call('Search', { id, query }); if (seq !== searchSequence || id !== workspace.id) return;
  $('search-results').innerHTML = results.map(r => `<button class="search-result" data-open="${esc(r.path)}" data-line="${r.line}"><strong>${esc(r.path)} · line ${r.line}</strong><span>${esc(r.text)}</span></button>`).join('') || empty(query ? 'No results' : 'Search filenames and file contents');
}
function renderTags() {
  const style = document.getElementById('note-tag-colors') || document.head.appendChild(document.createElement('style'));
  style.id = 'note-tag-colors';
  style.textContent = ':root{' + Object.entries(tagOverrides()).filter(([,ink]) => tagPalette.some(([,color]) => ink === color))
    .map(([tag,ink]) => `${tagVariable(tag)}:${ink};`).join('') + '}';
  $('tag-list').innerHTML = tags.map(({ name, count }) => `<div class="tag-row"><button class="tag-button" style="--tag-color:${tagColor(name)}" data-tag="${esc(name)}">#${esc(name)} <small>${count}</small></button><div class="tag-swatches" role="group" aria-label="Color for ${esc(name)}">${tagPalette.map(([label, color]) => `<button class="tag-swatch" style="--swatch:${color}" data-color-name="${esc(name)}" data-color="${color}" title="${label}" aria-label="${label} for ${esc(name)}" aria-pressed="${tagColor(name) === color}"></button>`).join('')}</div></div>`).join('') || empty('No tags');
}
function loadRecent() { recent.length = 0; try { const saved = JSON.parse(localStorage.getItem('org-recent-' + workspace.key) || '[]'); if (Array.isArray(saved)) recent.push(...saved.filter(p => typeof p === 'string').slice(0, 30)); } catch { /* UI preferences are disposable. */ } }

async function editorCommand(name) {
  if (!current() || view !== 'document') { notify('Open a document to use editing commands.'); return; }
  setMode('edit');
  if (name === 'todo' || name === 'schedule' || name === 'deadline') return editTaskAtCursor(name === 'schedule' ? 'scheduled' : name === 'deadline' ? 'deadline' : undefined);
  let extra = '';
  if (name === 'timestamp' || name === 'schedule' || name === 'deadline') {
    const data = await dialog(name === 'timestamp' ? 'Insert timestamp' : name === 'schedule' ? 'Schedule heading' : 'Set deadline', `<label>Date<input type="date" name="date" value="${today()}" required></label>`, 'Insert');
    if (!data) return; extra = data.get('date');
  }
  if (name === 'link') {
    if ($('modal').open) return;
    const path = active, editor = source;
    const files = workspace.files.filter(f => !f.directory && !isSettingsFile(f.path));
    const pending = dialog('Insert link', `<label>Existing note<select name="file"><option value="">Choose a note, or enter a URL below…</option>${files.map(f => `<option value="${esc(f.path)}">${esc(f.path)}</option>`).join('')}</select></label><label>URL or internal link<input name="target" required placeholder="https:// or file:relative/path.org"></label>`, 'Insert link');
    const select = $('modal-body').querySelector('select'), input = $('modal-body').querySelector('[name="target"]');
    const sectionLabel = document.createElement('label'); sectionLabel.textContent = 'Section';
    const section = document.createElement('select'); section.dataset.native = 'true'; sectionLabel.append(section);
    select.closest('label').after(sectionLabel); sectionLabel.hidden = true;
    select.addEventListener('change', run(async () => {
      sectionLabel.hidden = true; input.value = '';
      if (!select.value) return;
      const from = path.split('/').slice(0, -1), to = select.value.split('/');
      while (from.length && to.length && from[0] === to[0]) { from.shift(); to.shift(); }
      input.value = 'file:' + [...from.map(() => '..'), ...to.map(encodeURIComponent)].join('/');
      const file = select.value, base = input.value;
      const note = tabs.get(file) || await call('Read',{id:workspace.id,path:file});
      if (select.value !== file || !section.isConnected) return;
      section.replaceChildren(new Option('Whole note',''));
      const titles = new Set(), duplicates = new Set();
      for (const h of note.headings) { if (titles.has(h.title)) duplicates.add(h.title); titles.add(h.title); }
      for (const h of note.headings) {
        const id = h.properties?.CUSTOM_ID;
        const option = new Option('　'.repeat(Math.min(6,h.level-1)) + h.title,id ? '#'+encodeURIComponent(id) : '*'+encodeURIComponent(h.title));
        option.disabled = !id && duplicates.has(h.title);
        section.append(option);
      }
      sectionLabel.hidden = !note.headings.length;
      section.onchange = () => { input.value = base + (section.value ? '::'+section.value : ''); };
    }));
    const data = await pending; if (!data || active !== path || source !== editor) return;
    extra = data.get('target').trim(); if (!extra) return;
  }
  if (['promote', 'demote', 'todo', 'move-up', 'move-down', 'schedule', 'deadline'].includes(name)) {
    const t = current(), buffer = t.buffer, path = active;
    const line = source.value.slice(0, source.selectionStart).split('\n').length;
    if (['move-up','move-down'].includes(name) && line < (t.headings[0]?.line ?? Infinity)) {
      const lines = buffer.split('\n');
      const neighbor = line - 1 + (name === 'move-up' ? -1 : 1);
      // Keep a moved file keyword in the preamble and out of drawers/blocks.
      if (/^\s*#\+[\w-]+:/.test(lines[line-1]) && neighbor >= 0 && neighbor < lines.length && /^(?:\s*#\+[\w-]+:|\s*$)/.test(lines[neighbor])) {
        source.moveLine(name); return;
      }
      return;
    }
    const changed = await call('Edit', { source: buffer, line, operation: name, value: extra });
    if (active !== path || !liveDocument(path, t) || t.buffer !== buffer) { notify('The buffer changed while the command ran. Please try again.'); return; }
    let start = 0, end = buffer.length, changedEnd = changed.length;
    while (start < end && start < changedEnd && buffer[start] === changed[start]) start++;
    while (end > start && changedEnd > start && buffer[end - 1] === changed[changedEnd - 1]) { end--; changedEnd--; }
    replaceSelection(source, changed.slice(start, changedEnd), start, end); return;
  }
  command(source, name, extra);
}
async function fileMetadata() {
  const t = current(), editor = source, path = active;
  if (!t || view !== 'document') { notify('Open a note to edit file metadata.'); return; }
  const buffer = t.buffer, doc = await call('Preview', { source: buffer });
  const fields = [['TITLE', 'Title', 'A readable title for the note.'], ['FILETAGS', 'File tags', 'Apply to every heading. Separate tags with spaces or colons.'], ['CATEGORY', 'Category', 'Group this file’s tasks under a category.'], ['AUTHOR', 'Author', 'The author of this file.'], ['DESCRIPTION', 'Description', 'A short summary of the file.']];
  const form = dialog('File metadata', `<p>Common Org file settings. Leave a field blank to remove it.</p>${fields.map(([key,label,hint]) => `<label>${label}<input name="${key}" value="${esc(key === 'FILETAGS' ? (doc.metadata?.[key] || '').replaceAll(':', ' ').trim() : doc.metadata?.[key] || '')}"><small>${hint}</small></label>`).join('')}<details><summary>Custom properties</summary><p>Advanced values stored in the file’s top-level property drawer.</p><label>Property name<input name="customName" list="file-property-names" pattern="[A-Za-z0-9_@#%+\\-]+" placeholder="CUSTOM_ID"></label><datalist id="file-property-names">${Object.keys(doc.properties || {}).map(k => `<option value="${esc(k)}"></option>`).join('')}</datalist><label>Value<input name="customValue"></label><label><input type="checkbox" name="customRemove"> Remove this custom property</label></details>`, 'Save metadata');
  $('modal-body').querySelector('[name="customName"]').addEventListener('input', e => { $('modal-body').querySelector('[name="customValue"]').value = doc.properties?.[e.target.value.toUpperCase()] || ''; });
  const data = await form;
  if (!data || active !== path || !liveDocument(path, t) || t.buffer !== buffer) return;
  let changed = await call('Edit', { source: buffer, operation: 'file-metadata', value: JSON.stringify(Object.fromEntries(fields.map(([key]) => [key, data.get(key)]))) });
  if (data.get('customName').trim()) changed = await call('Edit', { source: changed, operation: 'file-property', value: JSON.stringify({name:data.get('customName').trim(), value:data.get('customValue'), remove:data.has('customRemove')}) });
  if (active !== path || !liveDocument(path, t) || t.buffer !== buffer) return;
  applySource(editor, buffer, changed);
}
async function headingAction(operation) {
  const t = current(), editor = source, path = active;
  if (!t || view !== 'document') { notify('Open a note and select a heading.'); return; }
  const buffer = t.buffer, line = buffer.slice(0, editor.selectionStart).split('\n').length;
  const doc = await call('Preview', { source: buffer });
  const heading = doc.headings.filter(h => h.line <= line).at(-1);
  if (!heading) { notify('Place the cursor inside a heading.'); return; }
  if (operation === 'child') {
    const title = await askText('Add subheading', `Under ${heading.title}`, '', 'Add heading');
    if (!title || active !== path || !liveDocument(path,t) || buffer !== t.buffer) return;
    const { at, level } = taskInsertion(buffer, doc.headings, heading.line);
    replaceSelection(editor, (buffer[at-1] === '\n' ? '' : '\n') + '*'.repeat(level) + ' ' + title + '\n', at, at);
    return;
  }
  if (operation === 'copy-link') {
    const id = heading.properties?.CUSTOM_ID;
    if (!id && doc.headings.filter(h => h.title === heading.title).length > 1) {
      notify('Several headings have this title. Give this one a Custom ID to link to it.'); return;
    }
    const file = path.split('/').pop();
    const target = `file:${encodeURIComponent(file)}::${id ? '#' : '*'}${encodeURIComponent(id || heading.title)}`;
    await navigator.clipboard.writeText(`[[${target}][${heading.title.replace(/[[\]\n]/g,' ')}]]`);
    notify('Section link copied · relative to this note’s folder'); return;
  }
  let value = '';
  if (operation === 'tags') {
    const fileTags = (doc.fileTags || []).join(' · ');
    const data = await dialog('Heading tags', `<p class="field-scope">${esc(heading.title)}</p><label>Tags on this heading<input name="tags" value="${esc(heading.tags.join(' '))}" placeholder="work important"></label><p>Separate tags with spaces.</p>${fileTags ? `<p>From this file: ${esc(fileTags)}</p>` : ''}`, 'Save tags');
    if (!data) return; value = data.get('tags');
  } else if (operation === 'property') {
    if (active === path && liveDocument(path,t) && buffer === t.buffer) return editNoteField('', false, heading);
    return;
  } else if (operation === 'set-state') {
    const data = await dialog('Task state', `<p class="field-scope">${esc(heading.title)}</p><label>State<select name="state" data-native><option value="">Regular heading</option>${(doc.workflow || []).map(state => `<option ${state === heading.state ? 'selected' : ''}>${esc(state)}</option>`).join('')}</select></label>`, 'Apply state');
    if (!data) return; value = data.get('state');
  } else if (operation === 'priority') {
    const existing = heading.priority || '';
    const data = await dialog('Heading priority', `<label>Priority<select name="priority">${[['','None'],['A','A · High'],['B','B · Normal'],['C','C · Low'], ...(!['','A','B','C'].includes(existing) ? [[existing,existing]] : [])].map(([v,label]) => `<option value="${v}" ${v === existing ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`, 'Save priority');
    if (!data) return; value = data.get('priority');
  }
  if (!liveDocument(path, t) || t.buffer !== buffer) { notify('The heading changed. Please try again.'); return; }
  if (operation === 'complete' && heading.state) return toggleEditorTask(path, t, editor, buffer, heading.line);
  const changed = await call('Edit', { source: buffer, line: heading.line, operation: operation === 'complete' && !heading.state ? 'todo' : operation, value });
  if (!liveDocument(path, t) || t.buffer !== buffer) return;
  applySource(editor, buffer, changed);
}
const insertionActions = [['heading', 'Heading'], ['bold', 'Bold'], ['italic', 'Italic'], ['underline', 'Underline'], ['code', 'Inline code'], ['strike', 'Strikethrough'], ['link', 'Link…'], ['timestamp', 'Timestamp…'], ['image', 'Embed image…'], ['mermaid', 'Mermaid diagram'], ['math', 'Inline math'], ['latex', 'Math block'], ['table', 'Table'], ['source-block', 'Code block'], ['quote', 'Quote block'], ['checklist', 'Checklist']];
async function insertContent(kind) {
  const t = current(); if (!t || view !== 'document') { notify('Open a note to insert content.'); return; }
  if (['heading', 'link', 'timestamp'].includes(kind)) return editorCommand(kind);
  setMode('edit'); const editor = source, before = t.buffer;
  const from = editor.selectionStart, to = editor.selectionEnd, selected = before.slice(from, to);
  let text;
  const marks = { bold: '*', italic: '/', underline: '_', code: '~', strike: '+' };
  if (marks[kind]) text = marks[kind] + (selected || 'text') + marks[kind];
  else if (kind === 'image') {
    const path = await askText('Embed image', 'Image path relative to this note', 'images/photo.png', 'Insert image');
    if (!path) return;
    if (/[\r\n\[\]]/.test(path)) { notify('Use an image path without brackets or line breaks.'); return; }
    text = `[[file:${path.replace(/^file:/, '')}]]`;
  } else if (kind === 'math') text = `\\(${selected || 'E = mc^2'}\\)`;
  else if (kind === 'checklist') text = '- [ ] ' + (selected || 'Task');
  else if (kind === 'table') text = '| Column 1 | Column 2 |\n|----------+----------|\n|          |          |\n';
  else {
    const block = { mermaid: ['src mermaid', 'flowchart LR\n  Idea --> Note\n  Note --> Action'], latex: ['src latex', 'E = mc^2'], 'source-block': ['src', 'code here'], quote: ['quote', 'Quoted text'] }[kind];
    if (!block) return;
    text = `#+begin_${block[0]}\n${selected || block[1]}\n#+end_${block[0].split(' ')[0]}\n`;
  }
  if (!liveDocument(active, t) || t.buffer !== before) { notify('The note changed. Please try again.'); return; }
  const block = ['mermaid','latex','source-block','quote','table','checklist','image'].includes(kind);
  if (block && from > 0 && before[from - 1] !== '\n') text = '\n' + text;
  replaceSelection(editor, text, from, to);
}
function showHeadingMenu(anchor = source, selectHeading) {
  if (!current() || view !== 'document') return;
  const heading = anchor.closest('[data-source-heading]');
  const folds = !heading || heading.updateFold ? [['Fold / unfold', () => headingFoldCommand('toggle')]] : [];
  if (heading?.updateFold) {
    const foldSubtree = collapsed => current().documentView.fold(Number(heading.dataset.sourceHeading), collapsed, true);
    folds.push(['Fold subtree', () => foldSubtree(true)], ['Expand subtree', () => foldSubtree(false)]);
  }
  const actions = [
    ['Edit task…', () => editTaskAtCursor(), 'Planning'], ['Task state…', () => headingAction('set-state')], ['Schedule work…', () => editTaskAtCursor('scheduled')], ['Set deadline…', () => editTaskAtCursor('deadline')], ['Set event date…', () => editTaskAtCursor('event')],
    ['Set priority…', () => headingAction('priority')], ['Clock in / out', clockHeading],
    ['Properties…', () => headingAction('property'), 'Heading'], ['Tags…', () => headingAction('tags')], ['Add subheading…', () => headingAction('child')],
    ['Focus on heading', focusHeading, 'Outline'], ['Copy section link', () => headingAction('copy-link')], ...folds,
    ['Move section…', () => showActionMenu(anchor,'Move section',[['Move up', () => editorCommand('move-up')],['Move down', () => editorCommand('move-down')],['Promote heading', () => editorCommand('promote')],['Demote heading', () => editorCommand('demote')]])],
  ];
  showActionMenu(anchor, 'Heading actions', actions.map(([label, execute, section]) =>
    [label, () => { selectHeading?.(); return execute(); }, section]));
}
function showActionMenu(anchor, title, actions) {
  const menu = document.createElement('dialog'); menu.className = 'heading-actions-menu'; menu.setAttribute('aria-label', title);
  actions.forEach(([label, execute, section]) => {
    if (section) { const group = document.createElement('div'); group.className = 'menu-section'; group.textContent = section; menu.append(group); }
    const button = document.createElement('button'); button.type = 'button'; button.textContent = label;
    button.addEventListener('click', run(async () => { menu.close(); await execute(); })); menu.append(button);
  });
  const rect = anchor.getBoundingClientRect(); document.body.append(menu); menu.showModal();
  menu.tabIndex = -1; menu.focus();
  const left = anchor.matches('.heading-menu-button') ? rect.left : rect.right - menu.offsetWidth;
  menu.style.left = `${Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, left))}px`;
  menu.style.top = `${Math.max(8, Math.min(innerHeight - menu.offsetHeight - 8, rect.bottom + 4))}px`;
  menu.addEventListener('click', e => { if (e.target === menu) menu.close(); });
  menu.addEventListener('keydown', e => {
    const key = e.ctrlKey && !e.altKey && !e.metaKey ? ({ n: 'ArrowDown', p: 'ArrowUp' }[e.key.toLowerCase()] || e.key) : e.key;
    if (!['ArrowDown','ArrowUp','Home','End'].includes(key)) return; e.preventDefault();
    const buttons = [...menu.querySelectorAll('button')], index = buttons.indexOf(document.activeElement);
    buttons[key === 'Home' ? 0 : key === 'End' ? buttons.length - 1 : index < 0 ? (key === 'ArrowDown' ? 0 : buttons.length - 1) : (index + (key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length].focus();
  });
  menu.addEventListener('close', () => { menu.remove(); if (!document.querySelector('dialog[open]') && anchor.isConnected) anchor.focus(); }, { once: true });
}
function headingFoldCommand(action) {
  const t = current();
  if (!t) { notify('Open a note to fold its headings.'); return; }
  if (t.mode === 'edit' && t.rawSource) { notify('Switch to the formatted editor to fold headings.'); return; }
  if (t.mode === 'preview') {
    const headings = [...t.surface.querySelectorAll('[data-source-heading]')].filter(h => h.updateFold);
    if (action.endsWith('-all')) {
      t.surface.querySelector('[data-ui="source"]').foldHeading(action);
      t.documentView.syncFolds();
    } else if (!t.documentView.foldSelectedList(action)) {
      const heading = headings.find(h => h.id === t.previewHeading) || headings.find(h => h.getClientRects().length);
      heading?.updateFold(action === 'fold' ? true : action === 'unfold' ? false : !heading.classList.contains('is-folded'));
    }
    return;
  }
  if (!source.foldHeading(action)) notify('No foldable heading or list item here.');
  source.focus();
}
const actionDefinitions = [
  ...insertionActions.filter(([id]) => !['heading', 'link', 'timestamp'].includes(id)).map(([id, label]) => ['insert-' + id, label, '', () => insertContent(id), 'file']),
  ...[
    ['file-properties', 'Edit file properties', '', () => editNoteField()],
    ['file-metadata', 'Edit file metadata', 'Mod+Alt+M', fileMetadata],
    ['file-source', 'Toggle Org source / formatted editor', '', changePresentation],
    ['file-new-tab', 'Open file in new tab', '', () => duplicateDocument(active)],
    ['split-right', 'Split right', '', () => duplicateDocument(active, 'right')],
    ['split-down', 'Split down', '', () => duplicateDocument(active, 'bottom')],
    ['file-rename', 'Rename or move file', '', () => fileAction(active, 'rename')],
    ['file-copy', 'Save a copy of file', '', () => fileAction(active, 'copy')],
    ['file-delete', 'Delete file', '', () => fileAction(active, 'delete')],
    ['new-task-at-cursor', 'New task at cursor', '', newTaskAtCursor],
    ['note-back', 'Go back in note history', '', () => navigateHistory(-1)],
    ['note-forward', 'Go forward in note history', '', () => navigateHistory(1)],
    ['show-whole-file', 'Show whole file', '', () => current().surface.querySelector('.focus-exit').click()],
    ['fold-all', 'Fold all headings', '', () => headingFoldCommand('fold-all')],
    ['unfold-all', 'Unfold all headings', '', () => headingFoldCommand('unfold-all')],
    ['fold-toggle', 'Toggle heading folding or list item', 'Mod+Alt+L', () => headingFoldCommand('toggle')],
    ['fold', 'Collapse current heading or list item', '', () => headingFoldCommand('fold')],
    ['unfold', 'Expand current heading or list item', '', () => headingFoldCommand('unfold')],
  ].map(action => [...action, 'file']),
  ...[
    ['heading-menu', 'Heading actions', () => showHeadingMenu()],
    ['task-toggle', 'Toggle task state', () => headingAction('complete')],
    ['heading-state', 'Set task state', () => headingAction('set-state')],
    ['heading-child', 'Add subheading', () => headingAction('child')],
    ['heading-tags', 'Edit heading tags', () => headingAction('tags')],
    ['heading-properties', 'Edit heading properties', () => headingAction('property')],
    ['heading-priority', 'Set heading priority', () => headingAction('priority')],
    ['heading-event', 'Set event date', () => editTaskAtCursor('event')],
    ['heading-focus', 'Focus on heading', focusHeading],
    ['heading-link', 'Copy section link', () => headingAction('copy-link')],
    ['clock-task', 'Clock in / out of heading', clockHeading],
  ].map(([id,label,execute]) => [id, label, '', execute, 'heading']),
  ['settings', 'Settings', 'Mod+,', () => setView('settings')],
  ['commands', 'Run command', 'Mod+P', () => openPalette('commands')],
  ['files', 'Find file by name', 'Mod+O', () => openPalette('files')],
  ['jump-heading', 'Jump to heading', 'Mod+Shift+O', openHeadingPalette],
  ['close-tab', 'Close focused tab', 'Mod+W', closeActiveTab],
  ['left-sidebar', 'Toggle left sidebar', 'Mod+Shift+L', () => toggleSidebar('left')],
  ['hide-ribbon', 'Hide app ribbon (toggle)', '', () => { localStorage.setItem('orbitalnote-hide-ribbon', String(localStorage.getItem('orbitalnote-hide-ribbon') !== 'true')); updateSidebars(); }],
  ['right-sidebar', 'Toggle right sidebar', 'Mod+Shift+R', () => toggleSidebar('right')],
  ['open-daily-note', "Journal: Open today's note", '', openDailyNote, 'workspace-edit'],
  ['new-note', 'New note', 'Mod+N', createFile, 'workspace-edit'], ['open-workspace', 'Open workspace', '', openWorkspace], ['save', 'Save note', 'Mod+S', save],
  ['agenda', 'Go to agenda', '', () => setView('agenda')], ['calendar', 'Go to calendar', '', () => setView('calendar')], ['search', 'Search workspace', '', () => setView('search')],
  ...[
    ['heading', 'Create heading', 'Alt+Enter'], ['promote', 'Promote heading', 'Alt+ArrowLeft'], ['demote', 'Demote heading', 'Alt+ArrowRight'],
    ['move-up', 'Move heading up', 'Alt+ArrowUp'], ['move-down', 'Move heading down', 'Alt+ArrowDown'],
    ['todo', 'Edit task at heading', 'Alt+T'], ['checkbox', 'Toggle checkbox', ''],
    ['timestamp', 'Insert timestamp', ''], ['schedule', 'Schedule heading', ''], ['deadline', 'Set deadline', ''], ['link', 'Insert link', ''],
    ['indent', 'Indent line', 'Tab'], ['outdent', 'Outdent line', 'Shift+Tab'],
  ].map(([id, label, key]) => [id, label, key, () => editorCommand(id), ['promote','demote','move-up','move-down','todo','schedule','deadline'].includes(id) ? 'heading' : 'editor']),
  ['undo', 'Undo edit', 'Mod+Z', () => replayAction('undo'), 'history'],
  ['follow-link', 'Open link at cursor', 'Mod+Enter', () => {
    const target = source?.linkAtCursor();
    if (target) return followNoteLink(target);
    notify('Place the cursor on a link to open it.');
  }, 'editor'],
  ['find-note', 'Find in note', 'Mod+F', () => { if (view === 'document') { if (mode !== 'edit') setMode('edit'); source?.openSearch(); } }],
  ['replace-note', 'Find and replace in note', 'Mod+Alt+F', () => { if (view === 'document') { if (mode !== 'edit') setMode('edit'); source?.openSearch(true); } }],
  ['redo', 'Redo edit', 'Mod+Shift+Z', () => replayAction('redo'), 'history'],
  ['preview', 'Preview document', '', () => setMode('preview')], ['edit', 'Edit source', '', () => setMode('edit')],
  ['toggle-editor-source', 'Toggle editor / source', 'Mod+E', () => { if (view === 'document') setMode(mode === 'edit' ? 'preview' : 'edit'); else if (view === 'agenda') $('agenda-minimal').click(); else if (view === 'calendar') $('calendar-reading').click(); }],
  ['zoom-in', 'Zoom in', 'Mod+=', () => zoomNative(1)], ['zoom-out', 'Zoom out', 'Mod+-', () => zoomNative(-1)], ['zoom-reset', 'Actual size', 'Mod+0', () => zoomNative(0)],
  ...Array.from({ length: 9 }, (_, i) => [`tab-${i + 1}`, `Select tab ${i + 1}`, `Mod+${i + 1}`, () => { const id = layout.focusedGroup().tabs[i]; if (id) layout.select(id); }]),
].map(([id, label, key, execute, scope = 'app']) => ({ id, label, key, execute, scope }));
const shortcuts = createShortcuts(actionDefinitions, $('keyboard-settings'), updateShortcutHints);
setupRibbon($('ribbon-settings'), $('ribbon-optional'), actionDefinitions);
function updateShortcutHints() {
  for (const [id, action] of [['quick-open', 'files'], ['palette-button', 'commands'], ['context-toggle', 'right-sidebar'], ['menu', 'left-sidebar']]) {
    document.getElementById(id).title = `${actionDefinitions.find(d => d.id === action).label} (${shortcuts.label(action)})`;
  }
  if ($('palette').open) renderPalette();
}
updateShortcutHints();
function fuzzy(text, query) { let i = 0; for (const c of text.toLowerCase()) if (c === query[i]) i++; return i === query.length; }
let headingPaletteItems = [];
async function openHeadingPalette() {
  const t = current(); if (!t) { notify('Open a note to jump to a heading.'); return; }
  const editor = t.surface.querySelector('[data-ui="source"]'), buffer = editor.value;
  const doc = await call('Preview', { source: buffer });
  if (current() !== t || editor.value !== buffer) return;
  const parents = [];
  headingPaletteItems = doc.headings.map(h => {
    while (parents.length && parents.at(-1).level >= h.level) parents.pop();
    const title = h.title || 'Untitled heading', context = [...parents.map(p => p.title), `Line ${h.line}`].join(' › ');
    parents.push({ level: h.level, title });
    return [title, context, () => {
      if (current() !== t || editor.value !== buffer) { notify('The note changed. Open Jump to heading again.'); return; }
      const pos = buffer.split('\n').slice(0, h.line - 1).reduce((n, line) => n + line.length + 1, 0);
      const focus = editor.getFocusRange();
      if (focus && (pos < focus.from || pos > focus.to)) t.surface.querySelector('.focus-exit')?.click();
      editor.jumpTo(pos);
      if (mode === 'preview') {
        t.documentView.syncFolds();
        const target = t.surface.querySelector(`[data-source-heading="${pos}"]`);
        if (target) requestAnimationFrame(() => { target.classList.add('preview-jump-highlight'); target.scrollIntoView({ block: 'center' }); });
      } else editor.focus();
    }];
  });
  openPalette('headings');
}
function openPalette(kind) { paletteKind = kind; $('palette-new-tab-hint').hidden = kind !== 'files'; $('palette-input').value = ''; $('palette-input').placeholder = kind === 'files' ? 'Open a file…' : kind === 'headings' ? 'Jump to heading…' : 'Find a command…'; $('palette').showModal(); $('palette-input').focus(); renderPalette(); }
const viewerFileCommands = new Set(['file-new-tab', 'split-right', 'split-down', 'show-whole-file', 'note-back', 'note-forward',
  'fold-all', 'unfold-all', 'fold-toggle', 'fold', 'unfold']);
function commandAvailable(action, heading) {
  if (workspace.folderRole === 'viewer') {
    if (action.scope === 'file' && !viewerFileCommands.has(action.id)) return false;
    if (action.scope === 'heading' || action.scope === 'editor' || ['save', 'edit', 'find-note', 'replace-note'].includes(action.id)) return false;
  }
  if (action.scope === 'history' || action.scope === 'workspace-edit') return !!workspace.id && workspace.folderRole !== 'viewer';
  if (action.scope === 'app') return true;
  if (!current()) return false;
  if (action.scope === 'heading') return !!heading;
  if (action.id === 'show-whole-file') return !!current().focusTitle;
  if (action.id === 'note-back' || action.id === 'note-forward') return !$(action.id).disabled;
  return true;
}
function renderPalette() {
  const q = $('palette-input').value.toLowerCase().trim();
  const heading = paletteKind === 'commands' && source?.focusHeadingRange();
  const items = paletteKind === 'files' ? workspace.files.filter(f => !f.directory).sort((a, b) => (recent.indexOf(a.path) < 0 ? 999 : recent.indexOf(a.path)) - (recent.indexOf(b.path) < 0 ? 999 : recent.indexOf(b.path))).map(f => [f.path, recent.includes(f.path) ? 'Recent' : '', () => openLinkedNote(f.path, undefined, active)]) : actionDefinitions.filter(d => commandAvailable(d, heading)).map(d => [d.label, shortcuts.binding(d.id) ? shortcuts.label(d.id) : '', d.execute]);
  paletteItems = (paletteKind === 'headings' ? headingPaletteItems : items).filter(item => fuzzy(item[0] + (paletteKind === 'headings' ? ' ' + item[1] : ''), q)); paletteSelection = 0; drawPalette();
}
function drawPalette() { $('palette-results').innerHTML = paletteItems.map((item, i) => `<button data-command-index="${i}" class="${i === paletteSelection ? 'selected' : ''}">${esc(item[0])}<kbd>${esc(item[1])}</kbd></button>`).join('') || '<p class="empty">No matches</p>'; }
async function executePalette(i, newTab = false) {
  const item = paletteItems[i]; if (!item) return;
  $('palette').close();
  if (paletteKind === 'files' && newTab) {
    if (tabs.has(item[0])) duplicateDocument(item[0]);
    else await openNote(item[0]);
  } else await item[2]();
}

document.addEventListener('keydown', e => {
  if (e.target.matches('[data-open][role="group"]') && ['Enter', ' '].includes(e.key)) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('click', run(async e => {
  const link = e.target.closest('[data-task-link]');
  if (link) {
    e.preventDefault();
    const target = link.dataset.taskLink;
    await followNoteLink(target, link.dataset.linkSource);
    return;
  }
  const b = e.target.closest('button, [data-month], [data-open]'); if (!b) return;
  if (b.hasAttribute('data-first-note')) return createFile('');
  if (b.dataset.ribbonCommand) {
    const action = actionDefinitions.find(action => action.id === b.dataset.ribbonCommand);
    if (!commandAvailable(action, action.scope === 'heading' && source?.focusHeadingRange())) return notify(`${action.label} is unavailable in this view.`);
    return action.execute();
  }
  if (b.dataset.sidebarField !== undefined) {
    return editNoteField(b.dataset.sidebarField,b.dataset.keyword === 'true');
  }
  if (b.dataset.noteField !== undefined) {
    activateTab(b.closest('[data-view-id]').dataset.viewId);
    if (b.dataset.noteField) return editDisplayedValue(b,b.dataset.noteField,b.dataset.keyword === 'true',current());
    return editNoteField(b.dataset.noteField, b.dataset.keyword === 'true');
  }
  if (b.dataset.colorName !== undefined) {
    const key = 'org-tag-colors-' + workspace.key;
    let colors; try { colors = JSON.parse(localStorage.getItem(key) || '{}'); } catch {}
    colors = Object.assign(Object.create(null), colors);
    colors[b.dataset.colorName] = b.dataset.color;
    localStorage.setItem(key, JSON.stringify(colors)); workspaceSettings.colorsChanged(); renderTags(); renderAgenda(); renderCalendar(); return;
  }
  if (b.dataset.complete !== undefined) return completeAgendaEntry(entries[Number(b.dataset.complete)]);
  if (b.dataset.editTask !== undefined) return editAgendaTask(entries[Number(b.dataset.editTask)]);
  if (b.dataset.clock !== undefined) return clockEntry(entries[Number(b.dataset.clock)]);
  if (b.dataset.open) {
    const line = Number(b.dataset.line) || undefined;
    if (b.closest('#agenda, #calendar') && layout.groups().length > 1) {
      const origin = layout.focusedGroup().id;
      const destination = layout.groups().find(g => g.id !== origin && g.active && (g.active.startsWith('file:') || g.active.startsWith('copy:'))) || layout.groups().find(g => g.id !== origin);
      const path = b.dataset.open, id = workspace.id;
      if (!tabs.has(path)) {
        const note = await call('Read', { id, path });
        if (workspace.id !== id) return;
        tabs.set(path, tabFrom(note));
        // Register the canonical view in the destination, leaving the planner visible.
        layout.focus(destination.id); renderTabs(); layout.select('file:' + path);
      } else { layout.focus(destination.id); duplicateDocument(path); }
      if (line) { setMode('edit'); source.jumpTo(source.value.split('\n').slice(0, line - 1).reduce((n, s) => n + s.length + 1, 0)); source.focus(); }
      return;
    }
    if (b.closest('#agenda, #calendar') && tabs.has(b.dataset.open)) {
      duplicateDocument(b.dataset.open);
      if (line) { setMode('edit'); source.jumpTo(source.value.split('\n').slice(0, line - 1).reduce((n, s) => n + s.length + 1, 0)); source.focus(); }
      return;
    }
    return openNote(b.dataset.open, line);
  }
  if (b.dataset.close) return closeTab(b.dataset.close);
  if (b.dataset.folder) { e.preventDefault(); return folderActions(b.dataset.folder, b); }
  if (b.dataset.fileActions) { e.preventDefault(); return showFileMenu(b.dataset.fileActions, b); }
  if (b.dataset.view) return setView(workspace.id ? b.dataset.view : 'welcome');
  if (b.dataset.mode) return setMode(b.dataset.mode);
  if (b.dataset.filter) { agendaFilter = b.dataset.filter; if (agendaFilter === 'today') agendaDate = ''; renderAgenda(); }
  if (b.hasAttribute('data-all-day-toggle')) { localStorage.setItem('orbitalnote-calendar-all-day-collapsed', String(b.getAttribute('aria-expanded') === 'true')); renderCalendar(); }
  if (b.dataset.calendar) { calendarMode = b.dataset.calendar; renderCalendar(); }
  if (b.dataset.capture) return capture(b.dataset.capture, b.dataset.time || '');
  if (b.dataset.day) { calendarDate = civil(b.dataset.day); calendarMode = 'day'; renderCalendar(); $('calendar-grid').focus({ preventScroll: true }); }
  if (b.dataset.month !== undefined) { calendarDate = new Date(calendarDate.getFullYear(), Number(b.dataset.month), 1, 12); calendarMode = 'month'; renderCalendar(); $('calendar-grid').focus({ preventScroll: true }); }
  if (b.dataset.jump) return openNote(active, Number(b.dataset.jump));
  if (b.dataset.tag) { $('search-input').value = ':' + b.dataset.tag + ':'; setView('search'); await search(); }
  if (b.dataset.commandIndex !== undefined) return executePalette(Number(b.dataset.commandIndex));
}));
for (const id of ['open-workspace', 'welcome-open', 'settings-open']) listen(id, 'click', openWorkspace);
listen('new-file', 'click', createFile);
listen('new-folder', 'click', createFolder);
listen('menu', 'click', () => toggleSidebar('left'));
listen('sidebar-close', 'click', () => { toggleSidebar('left'); $('menu').focus(); });
listen('context-toggle', 'click', () => toggleSidebar('right'));
listen('panel-scrim', 'click', () => { const trigger = mobileRightOpen ? 'context-toggle' : 'menu'; closeMobileSidebars(); $(trigger).focus(); });
listen('notice', 'click', () => notify(''));
listen('quick-open', 'click', () => openPalette('files')); listen('palette-button', 'click', () => openPalette('commands'));
listen('palette-input', 'input', renderPalette);
listen('palette-input', 'keydown', async e => { const key = e.ctrlKey && !e.altKey && !e.metaKey ? ({ n: 'ArrowDown', p: 'ArrowUp' }[e.key.toLowerCase()] || e.key) : e.key; if (key === 'ArrowDown' || key === 'ArrowUp') { e.preventDefault(); paletteSelection = Math.max(0, Math.min(paletteItems.length - 1, paletteSelection + (key === 'ArrowDown' ? 1 : -1))); drawPalette(); $('palette-results').querySelector('.selected')?.scrollIntoView({ block: 'nearest' }); } else if (key === 'Enter') { e.preventDefault(); await executePalette(paletteSelection, e.shiftKey); } });
listen('palette', 'click', e => { const r = $('palette').getBoundingClientRect(); if (e.target === $('palette') && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) $('palette').close(); });
listen('agenda-minimal', 'click', () => {
  const enabled = $('agenda').classList.toggle('minimal'), label = enabled ? 'Exit minimal view' : 'Enter minimal view';
  $('agenda-minimal').setAttribute('aria-pressed', String(enabled)); $('agenda-minimal').setAttribute('aria-label', label); $('agenda-minimal').title = label;
  $('agenda-minimal').innerHTML = icon(enabled ? 'pencil' : 'book');
  $('capture').disabled = enabled;
  (enabled ? $('agenda-minimal') : $('capture')).focus({ preventScroll: true });
});
listen('calendar-reading', 'click', () => {
  const enabled = $('calendar').classList.toggle('reading');
  const toggle = $('calendar-reading'), label = enabled ? 'Exit calendar reading mode' : 'Enter calendar reading mode';
  toggle.title = label; toggle.setAttribute('aria-label', label);
  toggle.setAttribute('aria-pressed', String(enabled)); toggle.innerHTML = icon(enabled ? 'pencil' : 'book');
  $('calendar-capture').disabled = enabled;
  if (enabled) $('calendar-query-builder').querySelector('[data-query-close]').click();
  $('calendar-grid').renderedHTML = null;
  renderCalendar();
  toggle.focus({preventScroll:true});
});
function updateCalendarOverflow() {
  const grid = $('calendar-grid');
  const reveal = $('calendar').dataset.revealDay;
  if (reveal && grid.clientWidth) {
    const day = grid.querySelector(calendarMode === 'week' ? `.time-day[data-time-date="${reveal}"]` : `.calendar-cell[data-drop-date="${reveal}"]`);
    if (day && grid.scrollWidth > grid.clientWidth) {
      const gutter = calendarMode === 'week' ? grid.querySelector('.time-labels').getBoundingClientRect().width : 0;
      grid.scrollLeft += day.getBoundingClientRect().left - grid.getBoundingClientRect().left - gutter - grid.clientLeft;
    }
    delete $('calendar').dataset.revealDay;
  }
}
new ResizeObserver(() => requestAnimationFrame(updateCalendarOverflow)).observe($('calendar-grid'));
$('line-numbers').value = localStorage.getItem('orbitalnote-line-numbers') || 'off';
$('preview-heading-shortcut').value = localStorage.getItem('orbitalnote-preview-heading-shortcut') || 'primary';
listen('preview-heading-shortcut', 'change', () => localStorage.setItem('orbitalnote-preview-heading-shortcut', $('preview-heading-shortcut').value));
$('initial-fold-state').value = localStorage.getItem('orbitalnote-initial-fold-state') === 'folded' ? 'folded' : 'expanded';
listen('initial-fold-state', 'change', () => localStorage.setItem('orbitalnote-initial-fold-state', $('initial-fold-state').value));
listen('line-numbers', 'change', () => { localStorage.setItem('orbitalnote-line-numbers', $('line-numbers').value); for (const t of [...tabs.values(), ...duplicateViews.values()]) t.surface?.querySelector('[data-ui="source"]')?.setLineNumbers($('line-numbers').value); });
$('monospace-mode').checked = localStorage.getItem('orbitalnote-monospace') === 'true';
for (const [id, fallback] of [['preview-indent', true], ['preview-indent-guides', false], ['hide-footer', false], ['touch-heading-hold', false]]) {
  const input = $(id), key = 'orbitalnote-' + id;
  input.checked = localStorage.getItem(key) === null ? fallback : localStorage.getItem(key) === 'true';
  const apply = () => document.documentElement.setAttribute('data-' + id, String(input.checked));
  apply(); listen(id, 'change', () => { localStorage.setItem(key, String(input.checked)); apply(); });
}
// Delegate across panes: preview titles and CodeMirror marks can both be
// replaced while a finger is down. Use the same menu action as a button tap.
function enableHeadingHold() {
  let press, swallowClick = false;
  const cancel = () => { clearTimeout(press?.timer); press = null; };
  window.addEventListener('pointerdown', event => {
    cancel();
    swallowClick = false;
    if (!event.isPrimary || event.pointerType !== 'touch' || !$('touch-heading-hold').checked ||
        !matchMedia('(hover: none)').matches || event.target.closest('a,button,input,summary')) return;
    const handle = event.target.closest('.preview-heading-title, .org-heading .org-marker');
    const menu = handle?.closest('[data-source-heading], .org-heading')?.querySelector('.heading-menu-button');
    if (!menu) return;
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, handle, timer: setTimeout(() => {
      if (!menu.isConnected || !handle.isConnected) return;
      swallowClick = true;
      menu.click();
    }, 500) };
  }, true);
  window.addEventListener('pointermove', event => {
    if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8) cancel();
  }, true);
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, cancel, true);
  window.addEventListener('blur', cancel);
  window.addEventListener('contextmenu', event => {
    if (press?.handle.contains(event.target)) event.preventDefault();
  }, true);
  window.addEventListener('click', event => {
    if (!swallowClick || !event.detail) return;
    swallowClick = false;
    event.preventDefault(); event.stopImmediatePropagation();
  }, true);
}
enableHeadingHold();
const updateHeadingModifier = event => document.documentElement.classList.toggle('heading-fold-modifier', primaryModifier(event) && !event.altKey && !event.shiftKey);
for (const type of ['keydown', 'keyup', 'pointerover']) window.addEventListener(type, updateHeadingModifier, true);
window.addEventListener('blur', () => document.documentElement.classList.remove('heading-fold-modifier'));
$('calendar-time-format').value = localStorage.getItem('orbitalnote-calendar-time-format') || '12';
listen('calendar-time-format', 'change', () => { localStorage.setItem('orbitalnote-calendar-time-format', $('calendar-time-format').value); renderCalendar(); renderAgenda(); });
setInterval(() => updateNowLine($('calendar-grid'), $('calendar-time-format').value), 30000);
const applyMonospace = () => document.documentElement.classList.toggle('monospace-mode', $('monospace-mode').checked);
applyMonospace();
listen('monospace-mode', 'change', () => { localStorage.setItem('orbitalnote-monospace', String($('monospace-mode').checked)); applyMonospace(); });
listen('capture', 'click', () => capture()); listen('calendar-capture', 'click', () => capture());
listen('agenda-query', 'input', renderAgenda); listen('kind-filter', 'change', renderAgenda);
listen('calendar-prev', 'click', () => shiftCalendar(-1)); listen('calendar-next', 'click', () => shiftCalendar(1)); listen('calendar-today', 'click', () => { calendarDate = new Date(); $('calendar').dataset.revealDay = today(); renderCalendar(); });
function shiftAgendaDay(delta) {
  const day = new Date((agendaDate || today()) + 'T12:00:00');
  day.setDate(day.getDate() + delta);
  agendaDate = dateKey(day); agendaFilter = 'today'; renderAgenda();
}
listen('agenda-prev', 'click', () => shiftAgendaDay(-1));
listen('agenda-next', 'click', () => shiftAgendaDay(1));
listen('agenda-today', 'click', () => { agendaDate = ''; agendaFilter = 'today'; renderAgenda(); });
listen('search-input', 'input', () => { searchSequence++; clearTimeout(searchTimer); searchTimer = setTimeout(() => search().catch(fail), 150); });
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
setupAppearance($('theme'), dark => setNativeTheme(dark).catch(fail));
resizeSidebar($('sidebar'), 'left');
$('vi-mode').checked = localStorage.getItem('org-vi-mode') === 'true';
listen('vi-mode', 'change', () => { localStorage.setItem('org-vi-mode', String($('vi-mode').checked)); for (const t of [...tabs.values(), ...duplicateViews.values()]) t.vi?.setEnabled($('vi-mode').checked); });
const dialogs = document.getElementsByTagName('dialog');
// Consume thumb buttons before the webview can use them for browser history.
// Navigate only on release; auxclick can follow the same mouseup.
for (const type of ['mousedown', 'mouseup', 'auxclick']) document.addEventListener(type, run(async e => {
  if (e.button !== 3 && e.button !== 4) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (type !== 'mouseup' || view !== 'document' || [...dialogs].some(dialog => dialog.open)) return;
  await navigateHistory(e.button === 3 ? -1 : 1);
}), true);
document.addEventListener('keydown', run(async e => {
  if (shortcuts.capture(e) || e.isComposing) return;
  const action = shortcuts.match(e);
  if ([...dialogs].some(dialog => dialog.open) && !['zoom-in', 'zoom-out', 'zoom-reset'].includes(action?.id)) return;
  if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey &&
      ['agenda', 'calendar'].includes(view) &&
      !e.target.closest('input, textarea, select, button, a, summary, [contenteditable="true"], [role="combobox"], [role="button"]')) {
    e.preventDefault(); e.stopImmediatePropagation(); await capture(); return;
  }
  const editing = source && current()?.mode === 'edit' && !e.target.closest('button') && (e.target === source || source.contains(e.target));
  if (action?.scope === 'history' && !editing && (e.target.closest('input,textarea,select,[contenteditable="true"]') || (view === 'document' && mode === 'edit'))) return;
  if (action && commandAvailable(action, action.scope === 'heading' && source?.focusHeadingRange()) && (action.scope !== 'editor' || editing)) {
    e.preventDefault(); e.stopImmediatePropagation(); await action.execute();
  } else if (e.key === 'Escape' && (mobileLeftOpen || mobileRightOpen)) {
    const trigger = mobileRightOpen ? 'context-toggle' : 'menu'; closeMobileSidebars(); $(trigger).focus();
  }
}), true);
window.addEventListener('beforeunload', e => { if ([...tabs.values()].some(dirty)) { e.preventDefault(); e.returnValue = ''; } });
async function closeActiveTab() {
  if ($('modal').open || $('palette').open) return;
  const id = layout.focusedGroup().active;
  if (id) await (id.startsWith('copy:') ? closeDuplicate(id) : id.startsWith('file:') ? closeTab(id.slice(5)) : closeViewTab(id));
}
await onCloseTab(run(closeActiveTab));
await onClose(run(async () => {
  const results = await Promise.allSettled([...tabs.keys()].map(path => save(path)));
  for (const result of results) if (result.status === 'rejected') fail(result.reason);
  if ([...tabs.values()].some(dirty) && !await confirm('Quit with unsaved edits?', 'Some tabs have unsaved changes. Cancel to save them, or discard them and quit.', 'Discard and quit')) return;
  await quit();
}));
let draggedEntry;
let draggedFile, movingFile = false;
function clearFileDrop() { $('tree').classList.remove('drop-target'); $('tree').querySelectorAll('.drop-target').forEach(el => el.classList.remove('drop-target')); }
function fileDropTarget(event) {
  const target = event.target.closest('[data-drop-folder]');
  if (!target || !draggedFile || draggedFile.id !== workspace.id) return null;
  const folder = target.dataset.dropFolder, from = draggedFile.path;
  if (folder === parentFolder(from) || folder === from || folder.startsWith(from + '/')) return null;
  return target;
}
$('tree').addEventListener('dragstart', e => {
  const el = e.target.closest('[data-move-path]'); if (!el || movingFile || workspace.folderRole === 'viewer') { e.preventDefault(); return; }
  draggedFile = { path: el.dataset.movePath, id: workspace.id };
  e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', draggedFile.path);
});
$('tree').addEventListener('dragover', e => {
  if (!draggedFile) return;
  const target = fileDropTarget(e); clearFileDrop();
  e.dataTransfer.dropEffect = target ? 'move' : 'none';
  if (target) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; target.classList.add('drop-target'); }
});
$('tree').addEventListener('dragleave', e => { if (!$('tree').contains(e.relatedTarget)) clearFileDrop(); });
$('tree').addEventListener('dragend', () => { draggedFile = null; clearFileDrop(); });
$('tree').addEventListener('drop', run(async e => {
  const target = fileDropTarget(e), item = draggedFile;
  if (item) e.preventDefault();
  draggedFile = null; clearFileDrop();
  if (!item || !target) return;
  e.preventDefault();
  if (movingFile || item.id !== workspace.id) return;
  if (refreshing) { notify('Workspace is updating. Try the move again.'); return; }
  const from = item.path, folder = target.dataset.dropFolder;
  const to = (folder ? folder + '/' : '') + from.split('/').pop();
  if (from === to) return;
  if (folder === from || folder.startsWith(from + '/')) { notify('Choose a folder outside the item being moved.', 'error'); return; }
  const affected = [...tabs].filter(([p]) => p === from || p.startsWith(from + '/'));
  if (affected.some(([, t]) => t.saving)) { notify('Wait for the save to finish before moving this item.'); return; }
  movingFile = true;
  try {
    await call('Rename', { id: item.id, path: from, to });
    moveJournalPath(from, to);
    openSequence++;
    for (const [p, t] of affected) { const next = to + p.slice(from.length); tabs.delete(p); t.path = next; tabs.set(next, t); if (active === p) active = next; }
    for (let i = 0; i < recent.length; i++) if (recent[i] === from || recent[i].startsWith(from + '/')) recent[i] = to + recent[i].slice(from.length);
    localStorage.setItem('org-recent-' + workspace.key, JSON.stringify(recent.slice(0, 30)));
    workspace = await call('Status'); await refreshData();
    renderTabs(); if (view === 'document') showDocument();
    notify(`Moved to ${to}`);
  } finally { movingFile = false; for (const t of tabs.values()) if (dirty(t) && !t.conflict && !t.saveError) scheduleSave(t); }
}));
$('calendar-grid').addEventListener('dragstart', e => {
  if (workspace.folderRole === 'viewer') { e.preventDefault(); return; }
  const b = e.target.closest('[data-entry]'); if (!b || b.draggable === false) return;
  if (entries[Number(b.dataset.entry)]?.stamp.kind === 'completed') { e.preventDefault(); return; }
  draggedEntry = entries[Number(b.dataset.entry)]; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', draggedEntry.title);
});
async function moveCalendarEntry(item, value) {
  if (item.projected) return;
  if (dirty(tabs.get(item.path)) || tabs.get(item.path)?.saving) { notify('Save your edits before moving this event.'); return; }
  const id = workspace.id, path = item.path;
  await actionHistory.perform('Reschedule task', async record => {
    checkActionTarget(id, path);
    const before = await call('Read', { id, path });
    if (before.revision !== item.revision) throw new Error('Task changed. Try again.');
    const saved = await call('Reschedule', { id, path, revision: item.revision, start: item.stamp.start, end: item.stamp.end, value: typeof value === 'string' ? value : JSON.stringify(value) });
    record(path, before, saved);
  });
  await refresh();
}
bindCalendarGestures($('calendar-grid'), {
  entry: index => entries[index],
  create: (date, time, endTime) => capture(date, time, endTime).catch(fail),
  change: (item, value) => moveCalendarEntry(item, value).catch(fail),
});
$('calendar-grid').addEventListener('dragover', e => { if (draggedEntry && e.target.closest('[data-drop-date]')) e.preventDefault(); });
$('calendar-grid').addEventListener('dragend', () => { draggedEntry = null; });
$('calendar-grid').addEventListener('drop', run(async e => {
  const cell = e.target.closest('[data-drop-date]'), item = draggedEntry; draggedEntry = null;
  if (!cell || !item) return; e.preventDefault(); const date = cell.dataset.dropDate;
  if (date === item.stamp.date) return;
  await moveCalendarEntry(item, date);
}));
async function restoreLayout() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem('org-layout-' + workspace.key) || 'null'); } catch {}
  if (saved?.tree && workspace.id) {
    const collect = node => node?.children ? node.children.flatMap(collect) : Array.isArray(node?.tabs) ? node.tabs : [];
    for (const id of new Set(collect(saved.tree))) {
      if (typeof id !== 'string') continue;
      if (id.startsWith('view:') && pages.has(id.slice(5))) {
        const name = id.slice(5); layout.open(id, { title: pageNames[name], icon: name === 'welcome' ? 'folder' : name, element: pages.get(name) }, false);
      } else if (id.startsWith('file:')) {
        const path = id.slice(5);
        try { tabs.set(path, tabFrom(await call('Read', { id: workspace.id, path }), { mode: saved.modes?.[path] === 'preview' ? 'preview' : 'edit' })); } catch { /* A previously open file may have been moved or removed. */ }
      }
    }
    renderTabs();
    for (const t of tabs.values()) renderDocument(t);
    for (const copy of saved.copies || []) if (typeof copy.id === 'string' && copy.id.startsWith('copy:') && tabs.has(copy.path)) duplicateDocument(copy.path, undefined, copy);
    layout.restore(saved);
  }
  if (!layout.tabs.size) setView(workspace.id ? 'agenda' : 'welcome');
  restoringLayout = false; layout.changed();
  if (window.OrbitalNoteAndroid) await setNativeTheme(document.documentElement.dataset.theme === 'dark');
}
const workspaceSettings = setupWorkspaceSettings($('workspace-settings-sync'), { workspace: () => workspace, call, colorsChanged: () => { renderTags(); renderAgenda(); renderCalendar(); } });
const settingsPage = $('settings');
settingsPage.querySelector('.page-heading').after(settingsPage.querySelector('.sync-setting'), $('workspace-settings-sync'));
mountSelectPickers(settingsPage);
try { workspace = await call('Status'); loadRecent(); await refreshData(); await restoreLayout(); renderTabs(); setInterval(() => refresh().catch(fail), 1000); }
catch (err) { fail(err); setView('welcome'); }
