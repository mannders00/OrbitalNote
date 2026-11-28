export const escapeHTML = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Textareas normalize line endings. Keep a raw buffer in parallel and splice
// only the changed range, preserving even mixed CRLF/LF outside that edit.
export function updateRaw(raw, before, after, eol) {
  let start = 0, oldEnd = before.length, newEnd = after.length;
  while (start < oldEnd && start < newEnd && before[start] === after[start]) start++;
  while (oldEnd > start && newEnd > start && before[oldEnd - 1] === after[newEnd - 1]) { oldEnd--; newEnd--; }
  const rawOffset = index => { let p = 0; for (let i = 0; i < index; i++) p += raw[p] === '\r' && raw[p + 1] === '\n' ? 2 : 1; return p; };
  return raw.slice(0, rawOffset(start)) + after.slice(start, newEnd).replaceAll('\n', eol) + raw.slice(rawOffset(oldEnd));
}

// Multiple replacements are one transaction. Preserve the exact bytes between
// them, including mixed line endings, rather than flattening the entire span.
export function updateRawChanges(raw, changes, eol) {
  let rawPos = 0, normalizedPos = 0, result = '';
  const advance = to => {
    while (normalizedPos < to) { rawPos += raw[rawPos] === '\r' && raw[rawPos + 1] === '\n' ? 2 : 1; normalizedPos++; }
  };
  for (const change of changes) {
    const previous = rawPos;
    advance(change.from); result += raw.slice(previous, rawPos) + change.insert.replaceAll('\n', eol);
    advance(change.to);
  }
  return result + raw.slice(rawPos);
}

// Cosmetic highlighting only: this never rewrites the buffer or parses agenda dates.
export function highlight(source) {
  let block = false;
  return source.split('\n').map(line => {
    if (/^\s*#\+begin_/i.test(line)) block = true;
    const code = block;
    if (/^\s*#\+end_/i.test(line)) block = false;
    if (code) return `<span class="syn-code">${escapeHTML(line)}</span>`;
    if (/^\s*(#|:[A-Z_]+:)/.test(line)) return `<span class="syn-meta">${escapeHTML(line)}</span>`;
    const re = /\[\[[^\]]+\](?:\[[^\]]*\])?\]|[<\[]\d{4}-\d{2}-\d{2}[^>\]\n]*[>\]]|\b(?:TODO|DONE|NEXT|WAITING|CANCELLED)\b|\s:[\w@:]+:\s*$|[~=][^~=]+[~=]/g;
    let out = '', last = 0;
    for (const match of line.matchAll(re)) {
      out += escapeHTML(line.slice(last, match.index));
      const v = match[0];
      const cls = v.startsWith('[[') ? 'link' : /^[<\[]\d/.test(v) ? 'time' : /^[~=]/.test(v) ? 'code' : v.includes(':') ? 'meta' : 'todo';
      out += `<span class="syn-${cls}">${escapeHTML(v)}</span>`; last = match.index + v.length;
    }
    out += escapeHTML(line.slice(last));
    return /^\*+\s/.test(line) ? `<span class="syn-heading${/^\*+\s+TODO(?:\s|$)/.test(line) ? ' syn-heading-todo' : ''}">${out}</span>` : out;
  }).join('\n') + '\n';
}

// Use native editing so commands participate in the WebView's undo stack.
export function replaceSelection(editor, text, start = editor.selectionStart, end = editor.selectionEnd) {
  if (editor.replaceText) { editor.replaceText(text, start, end); return; }
  editor.focus(); editor.setSelectionRange(start, end);
  if (!document.execCommand('insertText', false, text)) {
    editor.setRangeText(text, start, end, 'end');
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  }
}
export function lineRange(editor) {
  const start = editor.value.lastIndexOf('\n', editor.selectionStart - 1) + 1;
  let end = editor.value.indexOf('\n', editor.selectionEnd);
  if (end < 0) end = editor.value.length;
  return { start, end, text: editor.value.slice(start, end) };
}
export function command(editor, name, extra = '') {
  const { start, end, text } = lineRange(editor);
  if ((name === 'indent' || name === 'outdent') && !text.includes('\n') && editor.isTableRow?.()) {
    const lines = editor.value.split('\n');
    const current = editor.value.slice(0,start).split('\n').length - 1;
    let first = current, last = current;
    while (first > 0 && /^\s*\|/.test(lines[first-1])) first--;
    while (last+1 < lines.length && /^\s*\|/.test(lines[last+1])) last++;
    const cells = [];
    let at = start;
    for (let i = first; i < current; i++) at -= lines[i].length+1;
    for (const row of lines.slice(first,last+1)) {
      if (!/^\s*\|[-+|]+\s*$/.test(row)) {
        for (const match of row.matchAll(/\|([^|]*)(?=\||$)/g)) {
          if (match.index + 1 === row.trimEnd().length) break;
          const content = match[1], left = at + match.index + 1 + (content.match(/^ */)[0].length);
          cells.push({start:at+match.index, left, right:left+content.trim().length});
        }
      }
      at += row.length+1;
    }
    const index = cells.findLastIndex(cell => cell.start <= editor.selectionStart);
    const cell = cells[index + (name === 'indent' ? 1 : -1)];
    if (cell) editor.setSelectionRange(cell.left,cell.right);
    return;
  }
  if (name === 'heading') return replaceSelection(editor, '\n* ', end, end);
  if (name === 'promote' || name === 'demote') {
    if (!/^\*+ /.test(text)) return;
    return replaceSelection(editor, name === 'demote' ? '*' + text : text.replace(/^\*\*/, '*'), start, end);
  }
  if (name === 'todo') {
    if (!/^\*+ /.test(text)) return;
    return replaceSelection(editor, text.replace(/^(\*+ )(TODO |DONE )?/, (_, stars, state) => stars + (state === 'TODO ' ? 'DONE ' : state === 'DONE ' ? '' : 'TODO ')), start, end);
  }
  if (name === 'checkbox') return replaceSelection(editor, /\[[ X-]\]/.test(text) ? text.replace(/\[([ X-])\]/, (_, v) => v === 'X' ? '[ ]' : '[X]') : '- [ ] ' + text, start, end);
  if (name === 'indent' || name === 'outdent') return replaceSelection(editor, text.split('\n').map(l => name === 'indent' ? '  ' + l : l.replace(/^(  |\t)/, '')).join('\n'), start, end);
  if (name === 'timestamp') return replaceSelection(editor, `<${extra}>`);
  if (name === 'link') return replaceSelection(editor, `[[${extra}][${editor.value.slice(editor.selectionStart, editor.selectionEnd) || 'link'}]]`);
}
