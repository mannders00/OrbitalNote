// app/dev must use a disposable workspace. Verifies both presentations of one note.
import { chromium, webkit } from 'playwright';
import { strict as assert } from 'node:assert';
const base = process.env.BASE_URL || 'http://127.0.0.1:9267';
const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
const browser = await engine.launch({ headless: true, ...(engine === chromium ? { executablePath: process.env.CHROMIUM || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' } : {}) });
const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
const errors = []; page.on('pageerror', e => errors.push(e.message));
const api = async (method, data = {}) => (await page.request.post(base + '/api', { data: { method, ...data } })).json();
const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
try {
  const state = await api('Status'), path = 'view-sync.org';
  const old = state.files.some(f => f.path === path) ? await api('Read', { id: state.id, path }) : null;
  const text = '* Parent\nParent text.\n** Child\nChild text.\n** Sibling\nSibling text.\n' + Array.from({ length: 24 }, (_, i) => `* Section ${i + 1}\nParagraph for section ${i + 1}. ${'Readable prose with *formatting* and ~code~. '.repeat(6)}\n\nAnother paragraph for section ${i + 1}.\n\n`).join('') + '* Final\nFinal body line.\n';
  const raw = text.replaceAll('\n', '\r\n');
  await api('Save', { id: state.id, path, source: raw, revision: old?.revision || '' });
  await page.addInitScript(({ key, path }) => {
    localStorage.setItem('org-left-sidebar', 'closed'); localStorage.setItem('org-right-sidebar', 'closed');
    localStorage.setItem('org-layout-' + key, JSON.stringify({ tree: { id: 'reading', tabs: ['file:' + path], active: 'file:' + path }, focused: 'reading' }));
  }, { key: state.key, path });
  await page.goto(base);
  const note = page.locator('.ui-document'), editor = note.locator('[data-ui="source"]'), preview = note.locator('.ui-preview');
  await editor.waitFor();
  const toggle = async () => { await note.locator('.ui-preview-toggle').click(); await settle(); };
  const folds = () => editor.evaluate(el => el.getHeadingFolds());
  const childStart = text.indexOf('** Child');
  await editor.evaluate((el, start) => el.setHeadingFolds([start]), childStart);
  await toggle();
  assert.equal(await preview.locator('.preview-title-disclosure[aria-label="Expand heading: Child"]').count(), 1);
  await preview.getByRole('button', { name: 'Collapse heading: Parent', exact: true }).press('Enter');
  await toggle();
  assert.deepEqual(await folds(), [0, childStart]);
  await editor.evaluate(el => el.foldHeading('unfold'));
  await toggle();
  assert.ok(await preview.getByRole('button', { name: 'Expand heading: Child', exact: true }).isVisible());
  assert.ok(await preview.getByText('Sibling text.', { exact: true }).isVisible());
  await toggle();
  console.log('PASS bidirectional folds and retained nested folds');

  const target = text.indexOf('* Section 12');
  await editor.evaluate((el, pos) => { el.setHeadingFolds([]); el.jumpTo(pos); }, target); await settle();
  const before = await editor.evaluate(el => ({ scroll: el.scrollTop, start: el.selectionStart, end: el.selectionEnd }));
  await toggle();
  const bounds = await preview.boundingBox(), heading = await preview.getByRole('heading', { name: /Section 12/ }).boundingBox();
  assert.ok(heading && heading.y > bounds.y && heading.y < bounds.y + bounds.height, 'Same section stays in view');
  await toggle();
  const after = await editor.evaluate(el => ({ scroll: el.scrollTop, start: el.selectionStart, end: el.selectionEnd }));
  assert.ok(Math.abs(after.scroll - before.scroll) < 3, `${before.scroll} -> ${after.scroll}`);
  assert.equal(after.start, before.start); assert.equal(after.end, before.end);
  console.log('PASS exact edit/preview/edit viewport and cursor round trip');

  await toggle();
  await preview.getByRole('heading', { name: /Section 20/ }).evaluate(el => el.scrollIntoView({ block: 'start' })); await settle();
  const previewScroll = await preview.evaluate(el => el.scrollTop);
  await toggle();
  const readingPosition = await editor.evaluate(el => el.captureViewport().pos);
  assert.ok(readingPosition >= text.indexOf('* Section 20') - 5 && readingPosition < text.indexOf('* Section 21'), 'Reading scroll maps back to source');
  await toggle(); assert.ok(Math.abs(await preview.evaluate(el => el.scrollTop) - previewScroll) < 2, 'Exact preview/edit/preview round trip');
  await toggle();
  console.log('PASS preview scrolling transfers current reading position');

  await editor.evaluate(el => el.jumpTo(el.value.length)); await settle();
  const end = await editor.evaluate(el => { const caret = el.caretRect(), pane = el.viewport.getBoundingClientRect(); return { y: (caret.top + caret.bottom) / 2 - pane.top, height: pane.height }; });
  assert.ok(Math.abs(end.y - end.height / 2) < 35, JSON.stringify(end));
  await toggle(); await preview.evaluate(el => { el.scrollTop = el.scrollHeight; }); await settle();
  const tail = await preview.getByText('Final body line.', { exact: true }).boundingBox(), pane = await preview.boundingBox();
  assert.ok(Math.abs(tail.y + tail.height - pane.y - pane.height / 2) < 45);
  console.log('PASS trailing space and end-of-file cursor centering in both modes');

  for (const currentMode of ['preview', 'edit']) {
    await note.locator('.ui-file-actions').click(); await page.getByRole('button', { name: 'Fold all', exact: true }).click();
    assert.equal((await folds()).length, 28);
    await note.locator('.ui-file-actions').click(); await page.getByRole('button', { name: 'Unfold all', exact: true }).click();
    assert.deepEqual(await folds(), []);
    if (currentMode === 'preview') await toggle();
  }
  assert.equal((await api('Read', { id: state.id, path })).source, raw);
  await page.setViewportSize({ width: 412, height: 860 }); await settle();
  await editor.evaluate(el => el.jumpTo(el.value.length)); await settle();
  const mobileEnd = await editor.evaluate(el => { const caret = el.caretRect(), pane = el.viewport.getBoundingClientRect(); return { y: (caret.top + caret.bottom) / 2 - pane.top, height: pane.height }; });
  assert.ok(Math.abs(mobileEnd.y - mobileEnd.height / 2) < 35, JSON.stringify(mobileEnd));
  await toggle(); await toggle();
  console.log('PASS mobile tail sizing and mode switches');

  await editor.evaluate((el, childStart) => { el.setHeadingFolds([childStart]); el.replaceText('* Added\n\n', 0, 0); }, childStart);
  await toggle();
  await page.waitForFunction(start => document.querySelector(`[data-source-heading="${start}"] .preview-title-disclosure`)?.getAttribute('aria-expanded') === 'false', childStart + '* Added\n\n'.length);
  await toggle(); assert.deepEqual(await folds(), [childStart + '* Added\n\n'.length]);
  console.log('PASS source edits before folded headings and asynchronous preview refresh');
  const metadataText = '#+TITLE: Example\n* Parent\nSCHEDULED: <2026-10-01 Thu>\nCLOSED: [2026-10-02 Fri]\n:PROPERTIES:\n:ID: parent-id\n:END:\n** Child\nSCHEDULED: <2026-10-03 Sat>\n:PROPERTIES:\n:CUSTOM_KEY: child-value\n:END:\nParent text.\n* Meeting\n<2026-10-04 Sun 10:00-11:00>\n';
  await editor.evaluate((el, text) => { el.replaceText(text, 0, el.value.length); el.jumpTo(text.indexOf('Parent text.')); }, metadataText);
  await page.setViewportSize({ width: 1300, height: 900 }); await settle();
  assert.equal(await editor.locator('.org-planning-line').count(), 3);
  assert.equal(await editor.getByText('Custom key', { exact: true }).count(), 1);
  assert.equal(await editor.locator('.cm-line.org-heading.org-h2').count(), 1, 'A heading directly after :END: keeps its formatting');
  await editor.evaluate(el => { el.focus(); el.jumpTo(el.value.indexOf('parent-id')); });
  await settle();
  const visibleText = await editor.innerText();
  assert.ok(visibleText.includes(':ID: parent-id'));
  for (const literal of ['#+TITLE:', ':CUSTOM_KEY:', 'SCHEDULED:', 'CLOSED:']) assert.ok(!visibleText.includes(literal));
  await editor.evaluate(el => el.jumpTo(el.value.indexOf('2026-10-03')));
  assert.equal((await editor.innerText()).match(/SCHEDULED:/g)?.length, 1);
  await editor.getByRole('button', { name: 'Edit scheduled task' }).getByText('<2026-10-01 Thu>', { exact: true }).click();
  assert.equal(await page.locator('#task-kind-scheduled').isChecked(), true);
  assert.equal(await page.locator('#modal-body [name="title"]').inputValue(), 'Parent');
  await page.keyboard.press('Escape');
  await editor.getByRole('button', { name: 'Edit event task' }).getByText('<2026-10-04 Sun 10:00-11:00>').click();
  await page.locator('dialog[open] #task-kind-event').waitFor({ state: 'attached' });
  assert.equal(await page.locator('#task-kind-event').isChecked(), true);
  assert.equal(await page.locator('#modal-body [name="title"]').inputValue(), 'Meeting');
  await page.keyboard.press('Escape');
  await editor.evaluate(el => el.jumpTo(el.value.indexOf('Parent text.')));
  assert.equal(await editor.locator('.org-planning-line').count(), 3);
  await toggle();
  await preview.getByRole('button', { name: 'Edit ID: parent-id' }).waitFor();
  assert.equal(await preview.getByText('Properties', { exact: true }).count(), 0);
  assert.equal(await preview.locator('.preview-planning').count(), 3);
  await toggle();
  assert.equal(await editor.evaluate(el => el.value), metadataText);
  console.log('PASS raw metadata on cursor entry, compact planning and inline properties');
  const spacedHeadings = '*** TODO [#A] test \n\n** Requirements';
  await editor.evaluate((el, text) => el.replaceText(text, 0, el.value.length), spacedHeadings);
  await settle();
  const lines = editor.locator('.cm-line'), first = await lines.first().boundingBox(), last = await lines.last().boundingBox();
  for (const y of [first.y + first.height + 1, last.y - 1]) {
    await page.mouse.click(first.x + first.width / 2, y);
    assert.equal(await editor.evaluate(el => el.selectionStart), spacedHeadings.indexOf('\n') + 1);
  }
  console.log('PASS blank-line click between headings');
  const checklist = '- [ ] hi\n  + [X] hi\n    1. [-] hi\n';
  await editor.evaluate((el, text) => { el.replaceText(text, 0, el.value.length); el.jumpTo(text.length); }, checklist);
  let start = 0;
  for (const [index, text] of checklist.trimEnd().split('\n').entries()) {
    const line = editor.locator('.cm-line').nth(index);
    assert.equal(await line.evaluate(el => parseFloat(getComputedStyle(el).marginInlineStart)), 0);
    if (text.startsWith(' ')) {
      const ratio = await line.locator('.org-list-indent').evaluate(indent => {
        const width = indent.getBoundingClientRect().width;
        const whitespace = indent.dataset.indent;
        indent.dataset.indent = '';
        const original = indent.getBoundingClientRect().width;
        indent.dataset.indent = whitespace;
        return width / original;
      });
      assert.ok(Math.abs(ratio - 2) < 0.05);
    }
    const point = await line.evaluate(line => {
      const range = document.createRange(), node = line.lastChild;
      range.setStart(node, node.textContent.indexOf('hi')); range.setEnd(node, node.textContent.indexOf('hi') + 1);
      const r = range.getBoundingClientRect();
      return { x: r.right - 1, y: r.top + r.height / 2 };
    });
    await page.mouse.click(point.x, point.y);
    assert.equal(await editor.evaluate(el => el.selectionStart), start + text.indexOf('hi') + 1);
    await editor.evaluate((el, at) => el.jumpTo(at), start + text.indexOf('[') + 1);
    assert.ok((await line.innerText()).includes(text.trimStart().split(' hi')[0]));
    assert.ok(await editor.evaluate(el => { const rect = el.caretRect(); return rect.bottom > rect.top; }));
    start += text.length + 1;
  }
  await editor.locator('.source-checkbox').first().click();
  await page.waitForFunction(() => document.querySelector('[data-ui="source"]').value.startsWith('- [X] hi'));
  console.log('PASS checklist label clicks, visible source markers and checkbox toggles');
  const rawText = '* Parent\n- outer\n  - inner\n:LOGBOOK:\nentry\n:END:\n** Child\ninside child\n* End';
  await editor.evaluate((el, text) => { el.replaceText(text, 0, el.value.length); el.jumpTo(0); el.foldHeading('fold-all'); }, rawText);
  const savedFolds = await editor.evaluate(el => el.getFoldRanges());
  const presentation = async label => {
    await note.locator('[data-ui="file-actions"]').click();
    await page.getByRole('button', { name: label, exact: true }).click();
    await settle();
  };
  await presentation('Show Org source');
  assert.equal(await editor.locator('.cm-foldPlaceholder,.editor-heading-fold,.editor-header-divider').count(), 0);
  assert.match(await editor.innerText(), /inside child/);
  assert.equal(await editor.evaluate(el => el.foldHeading('fold-all')), false);
  await editor.evaluate(el => el.replaceText('Intro\n', 0, 0));
  await toggle();
  assert.equal(await preview.locator('.preview-title-disclosure').first().getAttribute('aria-expanded'), 'false');
  await toggle();
  assert.equal(await editor.locator('.cm-foldPlaceholder').count(), 0);
  await presentation('Use formatted editor');
  assert.deepEqual(await editor.evaluate(el => el.getFoldRanges()), savedFolds.map(r => ({ from: r.from + 6, to: r.to + 6 })));
  assert.equal(await editor.evaluate(el => el.value), 'Intro\n' + rawText);
  console.log('PASS raw source, mapped folds and preview/formatted round trips');
  const hitText = '#+TITLE: Pointer test\n#+AUTHOR: Example\n\n* Heading\nSelect exactly this word\nWrong row for selection\n';
  await editor.evaluate((el, text) => {
    el.replaceText(text, 0, el.value.length);
    el.jumpTo(text.indexOf('Heading'));
  }, hitText);
  await settle();
  for (const raw of [false, true]) {
    if (raw) await presentation('Show Org source');
    const { left, right, y } = await editor.locator('.cm-line').filter({ hasText: 'Select exactly' }).evaluate(line => {
      const range = document.createRange();
      range.setStart(line.firstChild, 7);
      range.setEnd(line.firstChild, 14);
      const rect = range.getBoundingClientRect();
      return { left: rect.left + 1, right: rect.right - 1, y: rect.top + rect.height / 2 };
    });
    await page.mouse.click(right, y);
    assert.equal(await editor.evaluate(el => el.selectionStart), hitText.indexOf('exactly') + 7);
    await page.mouse.move(left, y);
    await page.mouse.down();
    await page.mouse.move(right, y, { steps: 6 });
    await page.mouse.up();
    assert.equal(await editor.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), 'exactly');
  }
  await presentation('Use formatted editor');
  console.log('PASS click and drag offsets below file metadata in formatted and raw source');
  const largeText = Array.from({ length: 400 }, (_, i) => `* Heading ${i}\nBody ${i}\n** Child ${i}\nChild body\n`).join('');
  await editor.evaluate((el, text) => el.replaceText(text, 0, el.value.length), largeText);
  await toggle();
  await page.waitForFunction(() => document.querySelectorAll('.ui-preview .preview-title-disclosure').length === 800);
  await editor.evaluate(el => {
    const original = el.setHeadingFolds;
    el.foldBatchCalls = 0;
    el.setHeadingFolds = (...args) => { el.foldBatchCalls++; return original(...args); };
  });
  for (const mode of ['preview', 'edit']) {
    for (const [label, count] of [['Fold all', 800], ['Unfold all', 0]]) {
      await note.locator('.ui-file-actions').click();
      const elapsed = await page.getByRole('button', { name: label, exact: true }).evaluate(button => { const start = performance.now(); button.click(); return performance.now() - start; });
      assert.ok(elapsed < 3000, `${mode} ${label} took ${elapsed}ms`);
      assert.equal((await folds()).length, count);
      console.log(`PASS ${mode} ${label}: 800 headings in ${Math.round(elapsed)}ms`);
    }
    if (mode === 'preview') await toggle();
  }
  assert.ok(await editor.evaluate(el => el.foldBatchCalls <= 2), 'Bulk folding must not rebuild folds once per heading');
  assert.equal(await editor.evaluate(el => el.value), largeText);
  assert.deepEqual(errors, []);
  console.log('PASS file-menu folding from either mode; source bytes unchanged');
} finally { await browser.close(); }
