import test from 'node:test';
import assert from 'node:assert/strict';
import { createActionHistory } from './action-history.js';

const note = source => ({ source, revision: source });

test('a partial multi-note undo retains both the retry and the redo', async () => {
  const history = createActionHistory(), files = new Map([['a', 'edited elsewhere'], ['b', 'on']]);
  await history.perform('Switch clock', record => {
    record('a', note('on'), note('off'));
    record('b', note('off'), note('on'));
  });
  const write = (path, from, to) => {
    if (files.get(path) !== from.revision) throw new Error('Revision conflict');
    files.set(path, to.source);
  };
  await assert.rejects(history.replay('undo', write), /Revision conflict/);
  assert.equal(files.get('a'), 'edited elsewhere');
  assert.equal(files.get('b'), 'off');
  files.set('a', 'off');
  await history.replay('undo', write);
  assert.equal(files.get('a'), 'on');
  await history.replay('redo', write);
  await history.replay('redo', write);
  assert.deepEqual([...files.values()], ['off', 'on']);
});

test('a successful write stays undoable if the rest of its action fails', async () => {
  const history = createActionHistory();
  await assert.rejects(history.perform('Create notes', record => {
    record('first', null, note('created'));
    throw new Error('Second write failed');
  }));
  const writes = [];
  await history.replay('undo', (...args) => writes.push(args));
  assert.deepEqual(writes, [['first', note('created'), null]]);
  await history.perform('New action', record => record('other', null, note('new')));
  assert.equal(await history.replay('redo', () => assert.fail()), '');
});
