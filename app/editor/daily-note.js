import { headingRanges } from './headings.js';

export function dailyNoteTarget(source, date) {
  const year = String(date.getFullYear());
  const month = `${year}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  const day = `${month}-${String(date.getDate()).padStart(2, '0')}`;
  const titles = [year, `${month} ${date.toLocaleString('en-US', { month: 'long' })}`, `${day} ${date.toLocaleString('en-US', { weekday: 'long' })}`];
  const headings = headingRanges(source);
  let start = 0, end = source.length;
  for (const [index, title] of titles.entries()) {
    const siblings = headings.filter(h => h.start >= start && h.start < end && h.level === index + 1);
    const existing = siblings.find(h => h.title === title);
    if (existing) {
      start = existing.from + 1;
      end = existing.to;
      continue;
    }
    const later = siblings.find(h => /^\d{4}\b/.test(h.title) && h.title > title);
    const at = later?.start ?? (end < source.length ? end + 1 : end);
    const prefix = at && source[at - 1] !== '\n' ? '\n' : '';
    const branch = titles.slice(index).map((name, i) => `${'*'.repeat(index + i + 1)} ${name}\n`).join('');
    const insert = prefix + branch;
    return { at, insert: insert + (at < source.length ? '\n' : ''), cursor: at + insert.length };
  }
  const insert = start > end ? '\n' : '';
  return { at: end, insert, cursor: end + insert.length };
}
