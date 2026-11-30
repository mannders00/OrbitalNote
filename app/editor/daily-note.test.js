import { test, expect } from 'bun:test';
import { dailyNoteTarget } from './daily-note.js';

const date = new Date(2026, 10, 29);
const branch = '* 2026\n** 2026-11 November\n*** 2026-11-29 Sunday\n';

test('creates a date tree and reopens at the end of existing notes', () => {
  expect(dailyNoteTarget('', date)).toEqual({ at: 0, insert: branch, cursor: branch.length });
  const journal = branch + 'Walked downtown.';
  expect(dailyNoteTarget(journal, date)).toEqual({ at: journal.length, insert: '', cursor: journal.length });
});

test('inserts within the right month before a later day, ignoring example blocks', () => {
  const before = '#+begin_example\n' + branch + '#+end_example\n* 2026\n** 2026-11 November\n';
  const after = '*** 2026-11-30 Monday\nNotes';
  const target = dailyNoteTarget(before + after, date);
  expect(target.at).toBe(before.length);
  expect(target.insert).toBe('*** 2026-11-29 Sunday\n\n');
  expect(dailyNoteTarget(before + target.insert + after, date)).toEqual({ at: target.cursor, cursor: target.cursor, insert: '' });
});
