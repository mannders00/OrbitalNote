// Actions can touch several notes (e.g. switching clocks). Record each write
// only after it succeeds, so a partially failed action can still be reversed.
export function createActionHistory() {
  const undo = [], redo = [];
  let pending = Promise.resolve();
  function queue(fn) {
    const result = pending.then(fn);
    pending = result.catch(() => {});
    return result;
  }
  function snapshot(note) {
    return note?.revision ? { source: note.source, revision: note.revision } : null;
  }
  return {
    perform(label, action) {
      return queue(async () => {
        const changes = [];
        try {
          return await action((path, before, after) => {
            if (before?.revision !== after?.revision) changes.push({ path, before: snapshot(before), after: snapshot(after) });
          });
        } finally {
          if (changes.length) {
            redo.length = 0;
            undo.push({ label, changes, size: changes.reduce((n, c) => n + (c.before?.source.length || 0) + (c.after?.source.length || 0), 0) });
            let size = undo.reduce((n, a) => n + a.size, 0);
            while (undo.length > 1 && (undo.length > 100 || size > 32 * 1024 * 1024)) size -= undo.shift().size;
          }
        }
      });
    },
    replay(direction, write) {
      return queue(async () => {
        const backward = direction === 'undo';
        const from = backward ? undo : redo, to = backward ? redo : undo;
        const action = from.at(-1);
        if (!action) return '';
        const applied = [];
        try {
          while (action.changes.length) {
            const change = backward ? action.changes.at(-1) : action.changes[0];
            await write(change.path, backward ? change.after : change.before, backward ? change.before : change.after);
            if (backward) applied.unshift(action.changes.pop());
            else applied.push(action.changes.shift());
          }
          from.pop();
          return action.label;
        } finally {
          if (applied.length) to.push({ ...action, changes: applied });
        }
      });
    },
  };
}
