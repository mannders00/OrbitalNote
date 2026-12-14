import { EditorState, EditorSelection, StateField, StateEffect, Compartment, Transaction } from '@codemirror/state';
import { EditorView, ViewPlugin, Decoration, WidgetType, keymap, drawSelection, gutter, GutterMarker } from '@codemirror/view';
import { history, defaultKeymap, undo, redo, moveLineUp, moveLineDown } from '@codemirror/commands';
import { codeFolding, foldService, foldEffect, unfoldEffect, foldedRanges, unfoldAll } from '@codemirror/language';
import { headingRanges, listRanges } from './headings.js';
export { dailyNoteTarget } from './daily-note.js';
import { primaryModifier } from '../ui/platform.js';
import { icon } from '../ui/icons.js';
import { tagInk } from '../ui/tag-colors.js';
import { propertyLabel } from '../ui/property-label.js';
import { metadataRanges } from './metadata.js';
import { attachVim } from './vi.js';
import { noteSearch, openNoteSearch } from './search.js';
import { headingFocus, focusRange, focusEffect, externalEdit } from './focus.js';
import { collapsedLinks, linkAt } from './links.js';
import { noteLinkCompletion } from './link-completion.js';

const metadataLabels = new WeakMap();
function metadataLabel(state, from) {
  let labels = metadataLabels.get(state.doc);
  if (!labels) {
    labels = new Map(metadataRanges(state.doc.toString()).map(range => [range.from, range.label]));
    metadataLabels.set(state.doc, labels);
  }
  return labels.get(from);
}

function isFolded(state, from) {
  let folded = false;
  foldedRanges(state).between(from, from, start => { if (start === from) folded = true; });
  return folded;
}
// Programmatic Vim/scroll motions can land inside an atomic fold, bypassing
// CodeMirror's arrow-key skipping. Keep navigation outside hidden ranges;
// explicit reveals (search/jumps) carry unfold effects and remain intentional.
const skipFoldedSelection = EditorState.transactionFilter.of(tr => {
  if (!tr.selection || tr.docChanged || tr.effects.some(effect => effect.is(unfoldEffect))) return tr;
  const folds = foldedRanges(tr.startState), previous = tr.startState.selection.main;
  const skip = (pos, old) => {
    let target = pos;
    folds.between(pos, pos, (from, to) => {
      if (from < pos && pos <= to) target = pos >= old && to < tr.startState.doc.length ? Math.max(target, to + 1) : Math.min(target, from);
    });
    return target;
  };
  const ranges = tr.selection.ranges.map(range => EditorSelection.range(skip(range.anchor, previous.anchor), skip(range.head, previous.head)));
  const selection = EditorSelection.create(ranges, tr.selection.mainIndex);
  return selection.eq(tr.selection) ? tr : [tr, { selection }];
});
function foldHeading(view, heading, collapse = !isFolded(view.state, heading.from), recursive = false) {
  if (heading.to <= heading.from) return false;
  const source = recursive ? view.state.doc.toString() : '';
  const ranges = recursive ? [...headingRanges(source), ...listRanges(source)].filter(range => range.start >= heading.start && range.to <= heading.to && range.to > range.from).sort((a, b) => a.from - b.from) : [heading];
  const head = view.state.selection.main.head;
  view.dispatch({ effects: ranges.map(range => (collapse ? foldEffect : unfoldEffect).of(range)),
    ...(collapse && head > heading.from && head <= heading.to ? { selection: { anchor: heading.start } } : {}) });
  return true;
}
// Keep the widget's cursor geometry at its source position. The button itself
// is positioned in the heading margin; returning it directly makes native
// caret measurement jump to that margin in insert mode.
function headingControl(button) {
  const anchor = document.createElement('span');
  anchor.className = 'editor-heading-control';
  anchor.append(button);
  return anchor;
}
class HeadingFold extends WidgetType {
  constructor(heading, collapsed) { super(); this.heading = heading; this.collapsed = collapsed; }
  eq(other) { return this.collapsed === other.collapsed && this.heading.from === other.heading.from && this.heading.to === other.heading.to && this.heading.title === other.heading.title; }
  toDOM(view) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'editor-heading-fold' + (this.heading.kind === 'list' ? ' editor-list-fold' : '');
    button.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m9 5 7 7-7 7"/></svg>';
    button.addEventListener('mousedown', e => e.preventDefault());
    button.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      const start = view.state.doc.lineAt(view.posAtDOM(button.parentElement)).from;
      const heading = [...headingRanges(view.state.doc.toString()), ...listRanges(view.state.doc.toString())].find(h => h.start === start);
      if (heading) foldHeading(view, heading, undefined, primaryModifier(e));
    });
    const control = headingControl(button);
    if (this.heading.kind === 'list') control.classList.add('editor-list-control');
    else control.classList.add('heading-gutter-anchor');
    this.updateDOM(control);
    return control;
  }
  updateDOM(control) {
    const list = this.heading.kind === 'list';
    if (list !== control.classList.contains('editor-list-control')) return false;
    const button = control.firstElementChild;
    button.setAttribute('aria-expanded', String(!this.collapsed));
    button.setAttribute('aria-label', `${this.collapsed ? 'Expand' : 'Collapse'} ${list ? 'list item' : 'heading'}: ${this.heading.title}`);
    button.title = `${/Mac|iPhone|iPad/.test(navigator.platform) ? 'Cmd' : 'Ctrl'}-click to ${this.collapsed ? 'expand' : 'collapse'} this item and all nested headings and lists`;
    return true;
  }
  ignoreEvent() { return true; }
}

class ClockStatus extends WidgetType {
  eq() { return true; }
  toDOM() {
    const badge = document.createElement('span');
    badge.className = 'heading-clock-status'; badge.textContent = '◷ Clocking';
    badge.setAttribute('aria-label', 'Clock running');
    return badge;
  }
  ignoreEvent() { return true; }
}

class HeadingMenu extends WidgetType {
  constructor(line) { super(); this.line = line; }
  eq(other) { return this.line === other.line; }
  toDOM(view) {
    const button = document.createElement('button');
    button.className = 'heading-menu-button'; button.type = 'button';
    button.setAttribute('aria-label', 'Heading actions'); button.setAttribute('aria-haspopup', 'menu');
    button.innerHTML = icon('kebab');
    button.addEventListener('mousedown', e => e.preventDefault());
    button.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); view.contentDOM.dispatchEvent(new CustomEvent('heading-menu', { bubbles: true, detail: { line: view.state.doc.lineAt(view.posAtDOM(button.parentElement)).number, button } })); });
    const control = headingControl(button); control.classList.add('heading-gutter-anchor');
    return control;
  }
  ignoreEvent() { return true; }
}

class MetadataFold extends WidgetType {
  constructor(range, collapsed) { super(); this.range = range; this.collapsed = collapsed; }
  eq(other) { return this.collapsed === other.collapsed && this.range.from === other.range.from && this.range.to === other.range.to && this.range.label === other.range.label; }
  toDOM(view) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'editor-heading-fold editor-metadata-fold';
    button.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m9 5 7 7-7 7"/></svg>';
    button.setAttribute('aria-expanded', String(!this.collapsed));
    button.setAttribute('aria-label', `${this.collapsed ? 'Expand' : 'Collapse'} ${this.range.label.toLowerCase()}`);
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', event => {
      event.preventDefault(); event.stopPropagation();
      const start = view.state.doc.lineAt(view.posAtDOM(button.parentElement)).from;
      const range = metadataRanges(view.state.doc.toString()).find(range => range.start === start);
      if (range) foldHeading(view, range);
    });
    return headingControl(button);
  }
  ignoreEvent() { return true; }
}

// Only the field label is replaced. The title or property value remains
// ordinary selectable text in the same CodeMirror document and undo history.
class FieldLabel extends WidgetType {
  constructor(label) { super(); this.label = label; }
  eq(other) { return this.label === other.label; }
  ignoreEvent() { return false; }
  toDOM() {
    const span = document.createElement('span');
    span.className = 'org-field-label'; span.textContent = this.label;
    return span;
  }
}
class ChecklistBox extends WidgetType {
  constructor(line, checked) { super(); this.line = line; this.checked = checked; }
  eq(other) { return this.line === other.line && this.checked === other.checked; }
  toDOM(view) {
    const box = document.createElement('button');
    box.type = 'button'; box.className = 'source-checkbox';
    box.dataset.checkboxLine = this.line;
    box.setAttribute('role', 'checkbox');
    box.setAttribute('aria-checked', this.checked);
    box.setAttribute('aria-label', 'Toggle checklist item');
    box.onmousedown = event => event.preventDefault();
    box.onclick = event => {
      event.stopPropagation();
      view.contentDOM.dispatchEvent(new CustomEvent('checkbox-toggle', { bubbles: true, detail: { line: this.line } }));
    };
    return box;
  }
}
class PlanningEntry extends WidgetType {
  constructor(label, timestamp) { super(); this.label = label; this.timestamp = timestamp; }
  eq(other) { return this.label === other.label && this.timestamp === other.timestamp; }
  ignoreEvent() { return true; }
  toDOM(view) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'org-planning-entry';
    const label = document.createElement('span');
    label.className = 'org-field-label'; label.textContent = this.label;
    const date = document.createElement('span');
    date.className = 'org-time'; date.textContent = this.timestamp;
    button.append(label, date);
    button.setAttribute('aria-label', `Edit ${this.label.toLowerCase()} task: ${this.timestamp}`);
    button.onmousedown = event => event.preventDefault();
    button.onclick = event => {
      event.stopPropagation();
      const line = view.state.doc.lineAt(view.posAtDOM(button)).number;
      button.dispatchEvent(new CustomEvent('edit-planning', { bubbles: true, detail: { line, kind: this.label.toLowerCase() } }));
    };
    return button;
  }
}
const fileLabels = { TITLE: '', FILETAGS: 'Tags', AUTHOR: 'Author', CATEGORY: 'Category', DESCRIPTION: 'Summary', TODO: 'Workflow' };
const hiddenDrawerMarker = Decoration.replace({ block: true });
const headingTags = /\s+(:[\p{L}\p{N}_@#%:]+:)\s*$/u;

function decorateTags(ranges, value, start) {
  for (const match of value.matchAll(/[^:\s]+|:/g)) {
    const tag = match[0], from = start + match.index;
    const mark = tag === ':' ? { class: 'org-tag-delimiter' } : { class: 'note-tag', attributes: { style: `--tag-ink:${tagInk(tag)}` } };
    ranges.push(Decoration.mark(mark).range(from, from + tag.length));
  }
}

const starPointer = matchMedia('(hover: hover) and (pointer: fine)');
const inputModeChanged = StateEffect.define();
function decorations(state, onlyLine = 0) {
  const ranges = [], source = onlyLine ? state.doc.line(onlyLine).text : state.doc.toString();
  const headings = onlyLine ? [] : headingRanges(source), clocked = new Set();
  const starFolds = new Map();
  for (const [index, heading] of headings.entries()) {
    if (/^[ \t]*CLOCK:\s*\[[^\]\n]+\][ \t]*$/m.test(source.slice(heading.start, headings[index+1]?.start ?? source.length))) {
      clocked.add(heading.start);
      let hidden = false;
      foldedRanges(state).between(heading.start, heading.start, (from,to) => { if (from < heading.start && heading.start <= to) hidden = true; });
      const folded = isFolded(state, heading.from);
      if (!hidden) ranges.push(Decoration.widget({ widget: new ClockStatus(), side: folded ? 1 : -1 }).range(folded ? heading.to : heading.from));
    }
    if (heading.to > heading.from && source.slice(heading.from, heading.to).trim()) {
      const collapsed = isFolded(state, heading.from);
      if (starPointer.matches) starFolds.set(heading.start, { 'data-fold-star': '' });
      ranges.push(Decoration.widget({ widget: new HeadingFold(heading, collapsed), side: -2 }).range(heading.start));
    }
  }
  for (const range of onlyLine ? [] : metadataRanges(source)) {
    if (range.kind === 'PROPERTIES' && !isFolded(state, range.from)) continue;
    ranges.push(Decoration.widget({ widget: new MetadataFold(range, isFolded(state, range.from)), side: -2 }).range(range.start));
    ranges.push(Decoration.line({ class: 'org-metadata-fold-line' }).range(range.start));
  }
  for (const item of onlyLine ? [] : listRanges(source)) {
    if (item.to > item.from) {
      ranges.push(Decoration.widget({ widget: new HeadingFold(item, isFolded(state, item.from)), side: -2 }).range(item.marker));
      ranges.push(Decoration.line({ class: 'org-list-fold-line' }).range(item.start));
    }
  }
  const keywords = source.match(/^#\+TODO:\s*(.+)$/im)?.[1] || 'TODO | DONE';
  const [pending, finished = 'DONE'] = keywords.split('|');
  const words = text => text.trim().split(/\s+/).map(word => word.replace(/\(.*\)/, ''));
  const done = new Set(words(finished)), states = new Set([...words(pending), ...done]);
  const numberedLists = [];
  let blankLines = 0;
  let block = '', drawer = '', inFileHeader = !onlyLine;
  for (let n = onlyLine || 1; n <= (onlyLine || state.doc.lines); n++) {
    const line = state.doc.line(n), text = line.text;
    const number = /^([ \t]*)(\d+[.)])(?=[ \t]|$)/.exec(text);
    if (!block && !drawer) {
      if (text.trim()) {
        blankLines = 0;
        const indent = text.search(/\S/);
        while (numberedLists.length) {
          const list = numberedLists.at(-1);
          if ((number && indent === list.indent) || indent >= list.bodyIndent) break;
          numberedLists.pop();
        }
      } else if (++blankLines >= 2) numberedLists.length = 0;
    }
    const begin = /^\s*#\+begin_(\S+)/i.exec(text);
    if (!block && begin) block = begin[1].toLowerCase();
    if (block) {
      const end = text.trim().toLowerCase() === '#+end_' + block;
      const kind = block === 'quote' ? 'quote' : 'code';
      ranges.push(Decoration.line({ class: `org-block-${kind}${begin || end ? ' org-block-marker' : ''}${begin ? ' org-block-start' : ''}${end ? ' org-block-end' : ''}` }).range(line.from));
      if (end) block = '';
      continue;
    }
    if (/^\*+\s/.test(text)) drawer = '';
    if (drawer || /^\s*:[A-Za-z0-9_]+:\s*$/.test(text)) {
      const marker = text.trim().toUpperCase(), opening = !drawer;
      if (opening) drawer = marker;
      if (drawer === ':PROPERTIES:' && (opening || marker === ':END:')) {
        // Hide just this line. Consuming its newline also absorbs the next
        // line's CodeMirror decorations, including heading and property styles.
        ranges.push(hiddenDrawerMarker.range(line.from, line.to));
        if (!opening) drawer = '';
        continue;
      }
      ranges.push(Decoration.line({ class: 'org-metadata-line' }).range(line.from));
      if (text.length) ranges.push(Decoration.mark({ class: 'org-meta' }).range(line.from, line.to));
      if (drawer === ':PROPERTIES:') {
        const key = /^\s*:([^:\s]+):[ \t]*/.exec(text);
        if (key) {
          const name = key[1];
          ranges.push(Decoration.replace({widget:new FieldLabel(propertyLabel(name))}).range(line.from,line.from+key[0].length));
          ranges.push(Decoration.line({class: 'org-document-field'}).range(line.from));
        }
      }
      if (marker === ':END:') drawer = '';
      continue;
    }
    const heading = /^(\*+)\s+(?:(\S+)\s+)?/.exec(text);
    if (heading) {
      inFileHeader = false;
      ranges.push(Decoration.widget({ widget: new HeadingMenu(n), side: -3 }).range(line.from));
      ranges.push(Decoration.line({ class: `org-heading org-h${Math.min(heading[1].length, 6)}${clocked.has(line.from) ? ' org-clocked' : ''}` }).range(line.from));
      ranges.push(Decoration.mark({ class: 'org-marker', attributes: { style: `--heading-stars: ${heading[1].length}`, ...starFolds.get(line.from) } }).range(line.from, line.from + heading[1].length));
      const tags = headingTags.exec(text);
      const taskTitle = states.has(heading[2]);
      if (taskTitle) {
        const at = line.from + text.indexOf(heading[2], heading[1].length);
        ranges.push(Decoration.mark({ class: `task-state ${done.has(heading[2]) ? 'org-done' : 'org-todo'}`, attributes: { role: 'button', tabindex: '0', 'data-task-line': String(n), 'aria-label': `${done.has(heading[2]) ? 'Reopen' : 'Complete'} task: ${heading[2]}` } }).range(at, at + heading[2].length));
      }
      const prefix = taskTitle ? heading[0].length : text.match(/^\*+\s+/)[0].length;
      const priority = /^(\[#([a-z0-9])\])\s*/i.exec(text.slice(prefix));
      if (priority) ranges.push(Decoration.mark({ class: `priority priority-${priority[2].toLowerCase()}` }).range(line.from + prefix, line.from + prefix + priority[1].length));
      const start = prefix + (priority?.[0].length || 0), end = tags?.index ?? text.length;
      const titleClasses = [taskTitle && 'task-heading-title', starFolds.has(line.from) && 'source-fold-title'].filter(Boolean);
      if (start < end && titleClasses.length) ranges.push(Decoration.mark({ class: titleClasses.join(' ') }).range(line.from + start, line.from + end));
      if (tags) decorateTags(ranges, tags[1], line.from + tags.index + tags[0].indexOf(':'));
    }
    if (/^\s*(#\+|:)/.test(text) && text.length) {
      ranges.push(Decoration.line({ class: 'org-metadata-line' }).range(line.from));
      ranges.push(Decoration.mark({ class: 'org-meta' }).range(line.from, line.to));
    }
    const field = inFileHeader && /^#\+(TITLE|FILETAGS|AUTHOR|CATEGORY|DESCRIPTION|TODO):[ \t]*/i.exec(text);
    if (field) {
      const key = field[1].toUpperCase();
      if (key === 'FILETAGS') decorateTags(ranges, text.slice(field[0].length), line.from + field[0].length);
      ranges.push(Decoration.replace({ widget: new FieldLabel(fileLabels[key]) }).range(line.from, line.from + field[0].length));
      ranges.push(Decoration.line({ class: key === 'TITLE' ? 'org-document-title' : 'org-document-field' }).range(line.from));
    }
    if (n > 1 && /^\s*(?:SCHEDULED|DEADLINE|CLOSED):/.test(text) &&
        /^\s*(?:(?:SCHEDULED|DEADLINE|CLOSED):\s*[<[]\d{4}-[^>\]]+[>\]]\s*)+$/.test(state.doc.line(n - 1).text)) {
      ranges.push(Decoration.replace({ widget: new FieldLabel('') }).range(line.from - 1, line.from));
    }
    for (const match of text.matchAll(/(?:^|[ \t]+)(SCHEDULED|DEADLINE|CLOSED):[ \t]*([<[]\d{4}-[^>\]]+[>\]](?:--[<[]\d{4}-[^>\]]+[>\]])?)/g)) {
      if (!/^\s*(?:SCHEDULED|DEADLINE|CLOSED):/.test(text)) break;
      const at = line.from + match.index + match[0].indexOf(match[1]);
      const label = match[1][0] + match[1].slice(1).toLowerCase();
      const closed = match[1] === 'CLOSED';
      const widget = closed ? new FieldLabel(label) : new PlanningEntry(label, match[2]);
      const end = line.from + match.index + match[0].length;
      ranges.push(Decoration.replace({ widget }).range(at, closed ? end - match[2].length : end));
    }
    if (/^\s*(?:SCHEDULED|DEADLINE|CLOSED):/.test(text)) ranges.push(Decoration.line({ class: 'org-planning-line' }).range(line.from));
    const event = !inFileHeader && /^\s*(<\d{4}-\d{2}-\d{2}[^>]*>(?:--<\d{4}-\d{2}-\d{2}[^>]*>)?)\s*$/.exec(text);
    if (event) {
      const at = line.from + text.indexOf('<');
      ranges.push(Decoration.line({ class: 'org-planning-line' }).range(line.from));
      ranges.push(Decoration.replace({ widget: new PlanningEntry('Event', event[1]) }).range(at, at + event[1].length));
    }
    if (/^\s*\|/.test(text)) ranges.push(Decoration.line({ class: `org-table-line${/^\s*\|[-+|]+\s*$/.test(text) ? ' org-table-rule' : ''}` }).range(line.from));
    if (number) {
      const indent = number[1].length, marker = number[2];
      if (numberedLists.at(-1)?.indent !== indent) numberedLists.push({ indent, ordinal: 0 });
      const list = numberedLists.at(-1);
      list.bodyIndent = indent + marker.length;
      const reset = /^[ \t]+\[@(\d+)\](?=\s|$)/.exec(text.slice(list.bodyIndent));
      list.ordinal = reset ? Number(reset[1]) : list.ordinal + 1;
      const label = `${list.ordinal}.`;
      ranges.push(Decoration.mark({ class: 'org-list-number', attributes: {
        'data-ordinal': label, style: `min-width: ${label.length}ch`,
      } }).range(line.from + indent, line.from + list.bodyIndent));
    }
    const listIndent = /^([ \t]+)(?:[-+*]|\d+[.)])(?=[ \t]|$)/.exec(text);
    if (listIndent) {
      const indent = listIndent[1];
      ranges.push(Decoration.mark({ class: 'org-list-indent', attributes: { 'data-indent': indent } }).range(line.from, line.from + indent.length));
    }
    const checkbox = /^(\s*)([-+]|\d+[.)])\s+\[([ Xx-])\]/.exec(text);
    if (checkbox) {
      const [, indent, bullet, state] = checkbox;
      const at = line.from + checkbox[0].lastIndexOf('[');
      // The checkbox is the unordered list marker; numbered items keep their number.
      const from = /^\d/.test(bullet) ? at : line.from + indent.length;
      const checked = /x/i.test(state) ? 'true' : state === '-' ? 'mixed' : 'false';
      ranges.push(Decoration.replace({ widget: new ChecklistBox(n, checked) }).range(from, at + 3));
    } else {
      // An indented star can mark a list item; a leading star belongs to a heading.
      const bullet = /^(?:[ \t]*[-+]|[ \t]+\*)(?=[ \t]|$)/.exec(text);
      if (bullet) {
        const end = line.from + bullet[0].length;
        ranges.push(Decoration.mark({ class: 'org-list-bullet' }).range(end - 1, end));
      }
    }
    // The heading prefix is structural. Start inline markup at the title so
    // its stars can never pair with each other or with emphasis in the title.
    const prefixLength = heading ? heading[1].length : 0;
    for (const match of text.slice(prefixLength).matchAll(/(^|[\s(])([*\/_+~=])([^\s\n](?:.*?[^\s\n])?)\2(?=$|[\s.,!?;:)])/g)) {
      const at = line.from + prefixLength + match.index + match[1].length, end = at + match[0].length - match[1].length;
      const cls = { '*': 'org-bold', '/': 'org-italic', '_': 'org-underline', '+': 'org-strike', '~': 'org-code', '=': 'org-code' }[match[2]];
      ranges.push(Decoration.mark({ class: cls }).range(at, end));
      ranges.push(Decoration.mark({ class: 'org-format-marker' }).range(at, at + 1), Decoration.mark({ class: 'org-format-marker' }).range(end - 1, end));
    }
    for (const match of text.matchAll(/\[\[[^\]]+\](?:\[[^\]]*\])?\]|[<\[]\d{4}-\d{2}-\d{2}[^>\]\n]*[>\]]/g)) ranges.push(Decoration.mark({ class: match[0].startsWith('[[') ? 'org-link' : 'org-time' }).range(line.from + match.index, line.from + match.index + match[0].length));
  }
  return Decoration.set(ranges, true);
}
function updateDecorations(value, tr) {
  if (tr.effects.some(effect => effect.is(inputModeChanged))) return decorations(tr.state);
  if (!tr.docChanged) return foldedRanges(tr.startState) !== foldedRanges(tr.state) ? decorations(tr.state) : value;
  // Ordinary single-line prose edits cannot change Org structure. Map existing
  // decorations and re-tokenize that line, rather than scanning the entire file.
  let line, local = true;
  tr.changes.iterChanges((from, to, _fromB, _toB, insert) => {
    const candidate = tr.startState.doc.lineAt(from);
    if (line && line.number !== candidate.number || to > candidate.to || insert.lines !== 1) local = false;
    line = candidate;
  });
  const structural = /^(?:[ \t]+|\s*(?:[*#:|]|<\d{4}-|[-+]\s|\d+[.)](?:\s|$)|SCHEDULED:|DEADLINE:|CLOSED:|CLOCK:))/;
  if (local && line && !structural.test(line.text)) {
    const next = tr.state.doc.line(line.number);
    if (!structural.test(next.text) && !!line.text.trim() === !!next.text.trim()) {
      value.between(line.from, line.to, (_from, _to, decoration) => {
        if (/org-(?:block|metadata)/.test(decoration.spec.class || '')) local = false;
      });
      if (local) {
        const add = [];
        decorations(tr.state, next.number).between(next.from, next.to, (from, to, decoration) => add.push(decoration.range(from, to)));
        return value.map(tr.changes).update({ filterFrom: next.from, filterTo: next.to, filter: from => from < next.from || from > next.to, add, sort: true });
      }
    }
  }
  return decorations(tr.state);
}
const formattedStyle = StateField.define({ create: state => decorations(state), update: updateDecorations });
const focusChanged = StateEffect.define();
const editorFocused = StateField.define({
  create: () => false,
  update: (focused, tr) => tr.effects.find(effect => effect.is(focusChanged))?.value ?? focused,
});
function syncEditorFocus(_event, view) {
  // Focus can move during an editor update. Read the live view after that
  // update, rather than queuing a transaction tied to an old selection.
  queueMicrotask(() => {
    if (!view.dom.isConnected) return;
    const focused = view.hasFocus;
    if (view.state.field(editorFocused) !== focused) view.dispatch({ effects: focusChanged.of(focused) });
  });
}
const headerCache = new WeakMap();
function fileHeader(doc) {
  if (!headerCache.has(doc)) {
    let from = -1, to = -1, drawer = false;
    for (let n = 1; n <= doc.lines; n++) {
      const line = doc.line(n), text = line.text.trim();
      if (/^\*+\s/.test(text)) break;
      if (!drawer && (!text || /^#(?:\s|$)/.test(text))) continue;
      if (/^:PROPERTIES:$/i.test(text)) drawer = true;
      if (!drawer && !/^#\+[\w-]+:/.test(text)) break;
      if (from < 0) from = line.from;
      to = line.to;
      if (/^:END:$/i.test(text)) drawer = false;
    }
    headerCache.set(doc, from < 0 ? null : { from, to });
  }
  return headerCache.get(doc);
}
function activeSourceRange(state) {
  if (!state.field(editorFocused)) return null;
  const head = state.selection.main.head;
  const line = state.doc.lineAt(head);
  let metadata = false;
  state.field(formattedStyle).between(line.from, line.from, (from, _to, mark) => {
    if (from === line.from && isMetadataStyle(mark)) metadata = true;
  });
  if (metadata) return { from: line.from, to: line.to };
  let marker;
  state.field(formattedStyle).between(head, head, (from, to, mark) => {
    if (mark.spec.widget instanceof ChecklistBox || mark.spec.class === 'org-list-number') marker = { from, to, markerOnly: true };
  });
  if (marker) return marker;
  if (!/^\*+\s/.test(line.text)) return null;
  const tags = headingTags.exec(line.text);
  if (!tags) return null;
  const from = line.from + tags.index + tags[0].indexOf(':');
  return head >= from ? { from, to: line.to, tagsOnly: true } : null;
}
function isMetadataStyle(mark) {
  return mark === hiddenDrawerMarker || ['org-document-field', 'org-document-title', 'org-metadata-line', 'org-planning-line'].includes(mark.spec.class);
}
class HeaderDivider extends WidgetType {
  toDOM() {
    const divider = document.createElement('div');
    divider.className = 'editor-header-divider';
    divider.setAttribute('aria-hidden', 'true');
    return divider;
  }
}
const headerDivider = EditorView.decorations.compute(['doc', focusRange], state => {
  if (state.field(focusRange)) return Decoration.none;
  const header = fileHeader(state.doc);
  if (!header) return Decoration.none;
  const atEnd = header.to === state.doc.length;
  return Decoration.set([Decoration.widget({ widget: new HeaderDivider(), block: true, side: atEnd ? 1 : -1 }).range(atEnd ? header.to : header.to + 1)]);
});
function visibleStyle(state) {
  const styles = state.field(formattedStyle), range = activeSourceRange(state);
  if (!range) return styles;
  if (range.markerOnly) return styles.update({ filterFrom: range.from, filterTo: range.to, filter: (_from, _to, mark) =>
    !(mark.spec.widget instanceof ChecklistBox || mark.spec.class === 'org-list-number') });
  return styles.update({ filterFrom: range.from, filterTo: range.to, filter: (from, to, mark) =>
    (from < range.from && to < range.from) || from > range.to || (range.tagsOnly && !['org-tag-delimiter', 'note-tag'].includes(mark.spec.class)) });
}
const orgStyle = StateField.define({
  create: visibleStyle,
  update(value, tr) {
    if (tr.startState.field(formattedStyle, false) === tr.state.field(formattedStyle)) {
      const before = activeSourceRange(tr.startState), after = activeSourceRange(tr.state);
      if (before?.from === after?.from && before?.to === after?.to) return value;
    }
    return visibleStyle(tr.state);
  },
  provide: field => EditorView.decorations.from(field),
});
const labelRanges = new WeakMap();
const atomicFieldLabels = EditorView.atomicRanges.of(view => {
  const styles = view.state.field(orgStyle);
  if (!labelRanges.has(styles)) labelRanges.set(styles, styles.update({ filter: (_from,_to,d) => d === hiddenDrawerMarker || d.spec.widget instanceof FieldLabel }));
  return labelRanges.get(styles);
});
const listRangeCache = new WeakMap();
const revealHeadingMenu = StateEffect.define();
const revealedHeading = StateField.define({
  create: () => null,
  update(pos, tr) {
    const toggle = tr.effects.find(effect => effect.is(revealHeadingMenu));
    if (toggle) return toggle.value === pos ? null : toggle.value;
    if (pos == null) return null;
    pos = tr.changes.mapPos(pos);
    return tr.state.doc.lineAt(tr.state.selection.main.head).from === pos ? pos : null;
  },
  provide: field => EditorView.decorations.compute([field], state => {
    const pos = state.field(field);
    return pos == null ? Decoration.none : Decoration.set([Decoration.line({ class: 'heading-controls-visible' }).range(pos)]);
  }),
});
// Retain the formatted folds as data only while the raw document is editable.
const suspendedFolds = StateField.define({
  create: () => Decoration.none,
  update: (ranges, tr) => ranges.map(tr.changes),
});
function currentHeadingDecoration(state) {
  const line = state.doc.lineAt(state.selection.main.head);
  const className = /^\*+\s/.test(line.text) ? 'org-heading-current' : /^\s*(?:[-+]|\d+[.)])\s/.test(line.text) ? 'org-list-current' : '';
  if (!className) return Decoration.none;
  const ranges = [Decoration.line({ class: className }).range(line.from)];
  if (className === 'org-list-current') {
    let items = listRangeCache.get(state.doc);
    if (!items) { items = listRanges(state.doc.toString()); listRangeCache.set(state.doc, items); }
    const item = items.find(item => item.start === line.from && item.to > item.from);
    // On narrow panes the active item's whole subtree makes room together.
    // Siblings and non-foldable items retain their original source indentation.
    if (item) for (let n = line.number; n <= state.doc.lineAt(item.to).number; n++) {
      ranges.push(Decoration.line({ class: 'org-list-controls-space' }).range(state.doc.line(n).from));
    }
  }
  return Decoration.set(ranges, true);
}
const currentHeading = StateField.define({
  create: currentHeadingDecoration,
  update: (value, tr) => tr.docChanged || tr.selection ? currentHeadingDecoration(tr.state) : value,
  provide: field => EditorView.decorations.from(field),
});
const jumpEffect = StateEffect.define();
const jumpHighlight = StateField.define({
  create: () => Decoration.none,
  update(value, tr) {
    if (tr.docChanged || tr.selection) value = Decoration.none;
    for (const effect of tr.effects) if (effect.is(jumpEffect)) value = effect.value == null ? Decoration.none : Decoration.set([Decoration.line({class:'org-jump-highlight'}).range(tr.state.doc.lineAt(effect.value).from)]);
    return value;
  },
  provide: field => EditorView.decorations.from(field),
});

// Gutter rows already follow CodeMirror's variable block heights. Position the
// small number within each row using the first visual line's measured center,
// rather than the whole (possibly wrapped) heading or a fixed font-size offset.
const alignLineNumbers = ViewPlugin.fromClass(class {
  constructor(view) {
    this.measure = {
      read(view) {
        return [...view.dom.querySelectorAll('.cm-lineNumber-label[data-line-from]')].map(label => {
          const from = Number(label.dataset.lineFrom);
          if (from > view.state.doc.length) return null;
          const caret = view.coordsAtPos(from, 1);
          if (!caret) return null;
          const top = label.parentElement.getBoundingClientRect().top;
          return { label, offset: (caret.top + caret.bottom) / 2 - top - label.getBoundingClientRect().height / 2 };
        }).filter(Boolean);
      },
      write(positions) {
        for (const { label, offset } of positions) label.style.transform = `translateY(${offset}px)`;
      },
    };
    view.requestMeasure(this.measure);
  }
  update(update) { update.view.requestMeasure(this.measure); }
});

export function createEditor(host, getLinkNotes = () => ({ files: [] })) {
  let silent = false;
  let numberMode = 'off';
  class LineNumber extends GutterMarker {
    constructor(text, from = null) { super(); this.text = text; this.from = from; }
    eq(other) { return this.text === other.text && this.from === other.from; }
    toDOM() {
      const label = document.createElement('span'); label.className = 'cm-lineNumber-label'; label.textContent = this.text;
      if (this.from !== null) label.dataset.lineFrom = this.from;
      return label;
    }
  }
  const numbers = new Compartment(), vi = new Compartment(), presentation = new Compartment();
  let rawSource = false;
  let foldPress;
  const foldStar = '.org-marker[data-fold-star]';
  function toggleHeading(view, marker, recursive) {
    const start = view.state.doc.lineAt(view.posAtDOM(marker)).from;
    const ranges = marker.matches('.org-list-fold-line') ? listRanges : headingRanges;
    const heading = ranges(view.state.doc.toString()).find(h => h.start === start);
    return heading && foldHeading(view, heading, undefined, recursive);
  }
  let viAdapter;
  const liveStyles = [formattedStyle, orgStyle, collapsedLinks(orgStyle), atomicFieldLabels, headerDivider, currentHeading, revealedHeading,
    EditorView.atomicRanges.of(view => foldedRanges(view.state)), skipFoldedSelection,
    codeFolding({ preparePlaceholder: (state, range) => metadataLabel(state, range.from),
      placeholderDOM(view, onclick, label) {
      const placeholder = document.createElement('span'); placeholder.className = 'cm-foldPlaceholder' + (label ? ' editor-metadata-placeholder' : '');
      placeholder.textContent = label ? `${label} …` : '…';
      placeholder.setAttribute('aria-label', label ? `Expand ${label.toLowerCase()}` : 'Expand folded heading');
      placeholder.setAttribute('role', 'button'); placeholder.tabIndex = 0;
      const expand = event => {
        event.preventDefault(); event.stopPropagation();
        // A focused line block can include hidden preceding headings. Resolve
        // the clicked marker itself rather than the first fold in that block.
        const position = view.posAtDOM(placeholder);
        const effects = [];
        foldedRanges(view.state).between(position, position, (from, to) => {
          if (from === position) effects.push(unfoldEffect.of({ from, to }));
        });
        if (effects.length) view.dispatch({ effects });
      };
      placeholder.onclick = expand;
      placeholder.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') expand(event); };
      return placeholder;
    } }),
    foldService.of((state, from) => [...headingRanges(state.doc.toString()), ...listRanges(state.doc.toString()), ...metadataRanges(state.doc.toString())].find(h => h.start === from && h.to > h.from) || null),
  ];
  const extensions = [editorFocused.init(() => host.contains(document.activeElement)), EditorView.domEventObservers({ focus: syncEditorFocus, blur: syncEditorFocus }),
    vi.of([]), history(), drawSelection(), EditorView.lineWrapping, jumpHighlight, noteSearch, headingFocus, noteLinkCompletion(getLinkNotes),
    EditorView.scrollMargins.of(view => view.state.selection.main.head >= view.state.doc.line(view.state.doc.lines).from ? { bottom: view.scrollDOM.clientHeight / 2 } : {}),
    numbers.of([]),
    presentation.of(liveStyles),
    EditorView.domEventHandlers({ pointerdown(event) {
      const target = primaryModifier(event) && !event.altKey && !event.shiftKey && event.target.closest(`${foldStar}, .source-fold-title, .org-list-fold-line`);
      const inlineControl = event.target.closest('a, button, [role="checkbox"], [data-checkbox-line], .org-link');
      foldPress = event.button === 0 && target && !inlineControl ? { x: event.clientX, y: event.clientY, target } : null;
      return false;
    }, pointermove(event) {
      if (foldPress && Math.hypot(event.clientX - foldPress.x, event.clientY - foldPress.y) > 4) foldPress = null;
      return false;
    }, pointercancel() { foldPress = null; return false; }, mousedown(event, view) {
      if (primaryModifier(event)) {
        const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
        if (pos != null) {
          const link = linkAt(view.state, pos);
          if (link) { foldPress = null; event.preventDefault(); view.contentDOM.dispatchEvent(new CustomEvent('follow-link', { bubbles: true, detail: { target: link.target } })); return true; }
        }
        if (foldPress) { event.preventDefault(); return true; }
      }
      return false;
    }, click(event, view) {
      const marker = event.target.closest(foldStar);
      const pressed = foldPress;
      foldPress = null;
      if (marker && pressed?.target === marker && primaryModifier(event) && !event.altKey && !event.shiftKey) return toggleHeading(view, marker, true);
      const title = event.target.closest('.source-fold-title, .org-list-fold-line');
      if (title && pressed?.target === title && primaryModifier(event) && !event.shiftKey && !event.altKey) return toggleHeading(view, title, false);
      const task = event.target.closest('[data-task-line]');
      if (!task) {
        if (!rawSource && matchMedia('(hover: none)').matches &&
            !event.target.closest('button, a, [role="button"], .org-link')) {
          const line = event.target.closest('.org-heading');
          const pos = line ? view.state.doc.lineAt(view.posAtDOM(line)).from : null;
          view.dispatch({ effects: revealHeadingMenu.of(pos) });
        }
        return false;
      }
      event.preventDefault(); view.contentDOM.dispatchEvent(new CustomEvent('task-toggle', { bubbles: true, detail: { line: Number(task.dataset.taskLine) } })); return true;
    }, keydown(event, view) {
      const task = event.target.closest('[data-task-line]'); if (!task || !['Enter', ' '].includes(event.key)) return false;
      event.preventDefault(); view.contentDOM.dispatchEvent(new CustomEvent('task-toggle', { bubbles: true, detail: { line: Number(task.dataset.taskLine) } })); return true;
    }, drop(event) {
      // Pane tab drops belong to TabLayout, not the editor's text-drop handler.
      if (event.dataTransfer?.types.includes('application/x-orbitalnote-tab')) { event.preventDefault(); return true; }
      return false;
    } }),
    keymap.of([{ key: 'Enter', run(view) {
      const selection = view.state.selection.main; if (!selection.empty) return false;
      const line = view.state.doc.lineAt(selection.head), match = /^(\s*)([-+*]|\d+[.)])[ \t]+(\[[ Xx-]\][ \t]*)?(.*)$/.exec(line.text);
      // A column-zero star is an Org heading, not a list bullet.
      if (!match || (match[2] === '*' && !match[1]) || selection.head < line.to - match[4].length) return false;
      if (!match[4]) { view.dispatch({ changes: { from: line.from, to: line.to, insert: '' }, userEvent: 'input' }); return true; }
      const marker = /^\d/.test(match[2]) ? String(parseInt(match[2]) + 1) + match[2].slice(-1) : match[2];
      const insert = '\n' + match[1] + marker + (match[3] ? ' [ ] ' : ' ');
      view.dispatch({ changes: { from: selection.head, insert }, selection: { anchor: selection.head + insert.length }, scrollIntoView: true, userEvent: 'input' }); return true;
    } }, ...defaultKeymap]),
    EditorView.contentAttributes.of({ class: 'ui-source', 'aria-label': 'Org source editor', spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off', autocomplete: 'off', 'data-ui': 'source' }),
    EditorView.updateListener.of(update => {
      if (update.docChanged && !silent) {
        const changes = [];
        update.changes.iterChanges((from, to, _fromB, _toB, insert) => changes.push({ from, to, insert: insert.toString() }));
        const detail = { before: update.startState.doc.toString(), after: update.state.doc.toString(), changes };
        queueMicrotask(() => update.view.contentDOM.dispatchEvent(new CustomEvent('editor-input', { bubbles: true, detail })));
      }
      if (update.selectionSet) queueMicrotask(() => update.view.contentDOM.dispatchEvent(new Event('editor-selection')));
    })];
  const view = new EditorView({ parent: host, state: EditorState.create({ extensions }) });
  const editor = view.contentDOM;
  // Capture before Vim or a CodeMirror keymap consumes the keystroke.
  editor.addEventListener('keydown', event => {
    if (event.target === editor && !['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) {
      view.dom.classList.add('editor-keyboard-input');
    }
  }, true);
  const resumePointer = () => view.dom.classList.remove('editor-keyboard-input');
  view.dom.addEventListener('pointerdown', resumePointer, true);
  view.dom.addEventListener('pointermove', resumePointer, true);
  editor.moveLine = direction => (direction === 'move-up' ? moveLineUp : moveLineDown)(view);
  editor.isTableRow = () => {
    const line = view.state.doc.lineAt(view.state.selection.main.head);
    let table = false;
    view.state.field(orgStyle,false)?.between(line.from,line.from,(_from,_to,d) => {
      if (d.spec.class?.split(' ').includes('org-table-line')) table = true;
    });
    return table;
  };
  editor.setRawSource = enabled => {
    rawSource = !!enabled;
    const saved = view.state.field(suspendedFolds, false);
    if (rawSource === !!saved) return;
    if (rawSource) {
      const folds = foldedRanges(view.state);
      view.dispatch({ effects: presentation.reconfigure(suspendedFolds.init(() => folds)) });
    } else {
      const effects = [presentation.reconfigure(liveStyles)];
      if (saved.size) {
        const text = editor.value, selection = view.state.selection.main;
        const valid = new Map([...headingRanges(text), ...listRanges(text), ...metadataRanges(text)].map(r => [r.from, r.to]));
        for (let it = saved.iter(); it.value; it.next()) {
          if (valid.get(it.from) === it.to && !(selection.to > it.from && selection.from <= it.to))
            effects.push(foldEffect.of({ from: it.from, to: it.to }));
        }
      }
      view.dispatch({ effects });
    }
    host.classList.toggle('raw-source', enabled);
  };
  editor.linkAtCursor = () => linkAt(view.state)?.target;
  editor.classList.add('ui-source');
  editor.cursorPosition = () => {
    const at = view.state.selection.main.from, line = view.state.doc.lineAt(at);
    return { line: line.number, column: at - line.from + 1 };
  };
  Object.defineProperties(editor, {
    value: { get: () => view.state.doc.toString(), set: value => { silent = true; viAdapter?.beforeReset(); view.setState(EditorState.create({ doc: value, extensions })); editor.setLineNumbers(numberMode); viAdapter?.restore(); if (rawSource) editor.setRawSource(true); else editor.setMetadataFolds(metadataRanges(editor.value).filter(range => range.kind !== 'PROPERTIES').map(range => range.start)); silent = false; } },
    selectionStart: { get: () => view.state.selection.main.from },
    selectionEnd: { get: () => view.state.selection.main.to },
    selectionDirection: { get: () => view.state.selection.main.anchor > view.state.selection.main.head ? 'backward' : 'forward' },
    scrollTop: { get: () => view.scrollDOM.scrollTop, set: value => { view.scrollDOM.scrollTop = value; } },
    scrollLeft: { get: () => view.scrollDOM.scrollLeft, set: value => { view.scrollDOM.scrollLeft = value; } },
  });
  editor.syncValue = value => {
    const before = editor.value;
    if (before === value) return;
    let from = 0, to = before.length, end = value.length;
    while (from < to && from < end && before[from] === value[from]) from++;
    while (to > from && end > from && before[to - 1] === value[end - 1]) { to--; end--; }
    silent = true;
    try { view.dispatch({ changes: { from, to, insert: value.slice(from, end) }, annotations: [Transaction.addToHistory.of(false), externalEdit.of(true)] }); }
    finally { silent = false; }
  };
  editor.setSelectionRange = (from, to, direction) => {
    const clamp = n => Math.max(0, Math.min(view.state.doc.length, n));
    foldedRanges(view.state).between(0, view.state.doc.length, (start, end) => {
      if (from > start && from <= end) from = from >= view.state.selection.main.head ? Math.min(end + 1, view.state.doc.length) : start;
      if (to > start && to <= end) to = from;
    });
    view.dispatch({ selection: EditorSelection.single(clamp(direction === 'backward' ? to : from), clamp(direction === 'backward' ? from : to)) });
  };
  editor.replaceText = (text, from = editor.selectionStart, to = editor.selectionEnd) => { const visible = !editor.closest('[hidden], [inert]') && !!editor.getClientRects().length; if (visible) view.focus(); view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, scrollIntoView: visible, userEvent: 'input' }); };
  editor.jumpTo = position => {
    const pos = Math.max(0, Math.min(view.state.doc.length, position)), effects = [];
    foldedRanges(view.state).between(0, view.state.doc.length, (from,to) => { if (from < pos && pos <= to) effects.push(unfoldEffect.of({from,to})); });
    effects.push(jumpEffect.of(pos), EditorView.scrollIntoView(pos, {y:'center'}));
    view.dispatch({effects, selection:EditorSelection.create([EditorSelection.cursor(pos,1)])});
  };
  const clearJump = () => { if (view.state.field(jumpHighlight).size) view.dispatch({effects:jumpEffect.of(null)}); };
  document.addEventListener('pointerdown', clearJump);
  document.addEventListener('keydown', clearJump);
  view.scrollDOM.addEventListener('wheel', clearJump, {passive:true});
  editor.undo = () => undo(view); editor.redo = () => redo(view);
  editor.getFocusRange = () => view.state.field(focusRange);
  editor.getFocusedHeading = () => { const range = editor.getFocusRange(); return range && headingRanges(editor.value).find(h => h.start === range.from); };
  editor.findHeading = saved => {
    const matches = headingRanges(editor.value).filter(h => h.title === saved.title && h.level === saved.level);
    return matches.length === 1 ? matches[0] : matches.find(h => h.start === saved.start);
  };
  editor.setFocusRange = range => {
    const effects = [focusEffect.of(range)];
    // Reveal only enclosing folds; keep the focused heading and its descendants
    // exactly as they were. Folds outside this view must not hide its root.
    if (range) foldedRanges(view.state).between(0, range.from, (from, to) => {
      if (from < range.from && to >= range.from) effects.push(unfoldEffect.of({ from, to }));
    });
    view.dispatch({ effects, ...(range ? { selection: { anchor: range.from }, scrollIntoView: true } : {}) });
  };
  editor.focusHeadingRange = () => {
    const head = view.state.selection.main.head;
    return headingRanges(editor.value).filter(h => h.start <= head).at(-1);
  };
  editor.attachVi = status => (viAdapter = attachVim(view, vi, status));
  editor.openSearch = replace => openNoteSearch(view, replace);
  editor.getHeadingFolds = () => headingRanges(editor.value).filter(h => isFolded(view.state, h.from)).map(h => h.start);
  editor.getFoldRanges = () => {
    const ranges = [];
    foldedRanges(view.state).between(0, view.state.doc.length, (from, to) => ranges.push({ from, to }));
    return ranges.sort((a, b) => a.from - b.from || a.to - b.to);
  };
  editor.setFoldRanges = ranges => {
    if (rawSource) return;
    // RangeSet.between visits nested layers separately, not in source order.
    // CodeMirror's batch fold effects require ranges sorted by their start.
    ranges = [...ranges].sort((a, b) => a.from - b.from || a.to - b.to);
    const effects = editor.getFoldRanges().map(range => unfoldEffect.of(range));
    effects.push(...ranges.map(range => foldEffect.of(range)));
    const parent = ranges.find(range => range.from < editor.selectionStart && editor.selectionStart <= range.to);
    view.dispatch({ effects, ...(parent ? { selection: { anchor: parent.from } } : {}) });
  };
  editor.listRanges = () => listRanges(editor.value).map(h => ({ ...h, folded: isFolded(view.state, h.from) }));
  editor.foldAt = (start, collapse, recursive = false) => {
    if (rawSource) return false;
    const item = [...headingRanges(editor.value), ...listRanges(editor.value)].find(h => h.start === start);
    if (item) return foldHeading(view, item, collapse, recursive);
    return false;
  };
  editor.foldList = editor.foldAt;
  editor.metadataRanges = () => metadataRanges(editor.value).map(range => ({ ...range, folded: isFolded(view.state, range.from) }));
  editor.getMetadataFolds = () => editor.metadataRanges().filter(range => range.folded).map(range => range.start);
  editor.setMetadataFolds = starts => {
    if (rawSource) return;
    const selected = new Set(starts), ranges = metadataRanges(editor.value), effects = [];
    for (const range of ranges) effects.push((selected.has(range.start) ? foldEffect : unfoldEffect).of(range));
    const parent = ranges.find(range => selected.has(range.start) && range.from < view.state.selection.main.head && range.to >= view.state.selection.main.head);
    view.dispatch({ effects, ...(parent ? { selection: { anchor: parent.start } } : {}) });
  };
  editor.setHeadingFolds = starts => {
    if (rawSource) return;
    const selected = new Set(starts), headings = headingRanges(editor.value), effects = [];
    const headingEnds = new Set(headings.map(h => h.from));
    foldedRanges(view.state).between(0, view.state.doc.length, (from, to) => { if (headingEnds.has(from)) effects.push(unfoldEffect.of({ from, to })); });
    const collapsed = headings.filter(h => selected.has(h.start) && h.to > h.from);
    effects.push(...collapsed.map(h => foldEffect.of(h)));
    const parent = collapsed.find(h => h.from < view.state.selection.main.head && h.to >= view.state.selection.main.head);
    view.dispatch({ effects, ...(parent ? { selection: { anchor: parent.start } } : {}) });
  };
  editor.captureViewport = () => {
    const bounds = view.scrollDOM.getBoundingClientRect(), content = editor.getBoundingClientRect();
    const pos = view.posAtCoords({ x: content.left + parseFloat(getComputedStyle(editor).paddingLeft) + 5, y: bounds.top + Math.min(24, bounds.height / 4) }, false) ?? 0;
    const rect = view.coordsAtPos(pos);
    return { pos, offset: rect ? rect.top - bounds.top : 0, scroll: view.scrollDOM.scrollTop };
  };
  editor.restoreViewport = (anchor, restored = () => {}) => {
    if (!anchor.relocate && anchor.scroll != null) {
      view.scrollDOM.scrollTop = anchor.scroll;
      view.requestMeasure({ key: editor, read: () => anchor.scroll, write: scroll => { if (editor.getClientRects().length) { view.scrollDOM.scrollTop = scroll; restored(); } } });
      return;
    }
    const pos = Math.max(0, Math.min(view.state.doc.length, Math.round(anchor.pos)));
    if (anchor.relocate) editor.setSelectionRange(pos, pos);
    view.dispatch({ effects: EditorView.scrollIntoView(pos, { y: 'start', yMargin: 0 }) });
    // CodeMirror applies scrollIntoView after its measure writes. Measure the
    // rendered line on the following frame so that scroll cannot undo the offset.
    const doc = view.state.doc;
    requestAnimationFrame(() => {
      if (view.state.doc !== doc || !editor.getClientRects().length) return;
      view.requestMeasure({ key: editor, read: () => view.coordsAtPos(pos), write: rect => {
        if (!rect || !editor.getClientRects().length) return;
        view.scrollDOM.scrollTop += rect.top - view.scrollDOM.getBoundingClientRect().top - anchor.offset;
        restored();
      } });
    });
  };
  editor.foldHeading = action => {
    if (rawSource) return false;
    if (action === 'unfold-all') return unfoldAll(view);
    const headings = headingRanges(view.state.doc.toString()).filter(h => h.to > h.from);
    if (action === 'fold-all') {
      const focus = editor.getFocusRange();
      const ranges = [...headings, ...listRanges(editor.value).filter(h => h.to > h.from), ...metadataRanges(editor.value)].filter(h => !focus || h.start >= focus.from && h.to <= focus.to).sort((a, b) => a.start - b.start);
      const head = view.state.selection.main.head;
      const parent = ranges.find(h => h.from < head && h.to >= head);
      view.dispatch({ effects: ranges.map(h => foldEffect.of(h)), ...(parent ? { selection: { anchor: parent.start } } : {}) });
      return ranges.length > 0;
    }
    const head = view.state.selection.main.head;
    const metadata = metadataRanges(editor.value).find(range => range.start <= head && range.to >= head);
    const item = listRanges(editor.value).filter(h => h.to > h.from && h.start <= head && h.to >= head).at(-1);
    const heading = metadata || item || headings.find(h => h.start <= head && h.from >= head) || headings.filter(h => h.start <= head && h.to >= head).at(-1);
    if (!heading) return false;
    return foldHeading(view, heading, action === 'fold' ? true : action === 'unfold' ? false : undefined);
  };
  editor.reveal = () => view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: 'nearest' }) });
  editor.scrollVi = (direction, halfPage, count = 1) => {
    const scroller = view.scrollDOM, head = view.state.selection.main.head;
    const caret = view.coordsAtPos(head), bounds = scroller.getBoundingClientRect();
    const amount = direction * count * (halfPage ? scroller.clientHeight / 2 : view.defaultLineHeight);
    const top = Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, scroller.scrollTop + amount));
    const delta = top - scroller.scrollTop;
    if (caret && delta) {
      const y = (caret.top + caret.bottom) / 2, inset = (caret.bottom - caret.top) / 2;
      const target = halfPage ? y + delta : Math.max(bounds.top + inset, Math.min(bounds.bottom - inset, y - delta)) + delta;
      if (Math.abs(target - y) > .5) {
        const next = view.posAtCoords({ x: caret.left, y: target }, false);
        if (next != null) view.dispatch({ selection: { anchor: next }, userEvent: 'select' });
      }
    }
    scroller.scrollTop = top;
  };
  editor.setLineNumbers = mode => {
    numberMode = mode;
    view.dispatch({ effects: numbers.reconfigure(mode === 'off' ? [] : [gutter({
      class: 'cm-lineNumbers',
      lineMarker(view, line) {
        const number = view.state.doc.lineAt(line.from).number, current = view.state.doc.lineAt(view.state.selection.main.head).number;
        return new LineNumber(String(mode === 'relative' ? Math.abs(number - current) || number : number), line.from);
      },
      lineMarkerChange: update => update.selectionSet || update.docChanged,
      initialSpacer: view => new LineNumber(String(view.state.doc.lines)),
      updateSpacer: (spacer, update) => new LineNumber(String(update.state.doc.lines)),
    }), alignLineNumbers]) });
  };
  editor.caretRect = () => { const head = view.state.selection.main.head; return view.coordsAtPos(head, head === view.state.doc.lineAt(head).from ? 1 : -1); };
  editor.refresh = () => view.requestMeasure();
  document.addEventListener('appearance-change', editor.refresh);
  editor.viewport = view.scrollDOM;
  const tail = new ResizeObserver(() => {
    if (view.scrollDOM.clientHeight) { editor.style.setProperty('--document-tail', `${view.scrollDOM.clientHeight / 2}px`); view.requestMeasure(); }
  });
  tail.observe(view.scrollDOM);
  const updateInputMode = () => view.dispatch({ effects: inputModeChanged.of(null) });
  starPointer.addListener(updateInputMode);
  editor.dispose = () => { starPointer.removeListener(updateInputMode); tail.disconnect(); document.removeEventListener('appearance-change', editor.refresh); document.removeEventListener('pointerdown', clearJump); document.removeEventListener('keydown', clearJump); view.destroy(); };
  return editor;
}
