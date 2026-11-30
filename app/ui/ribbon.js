export function setupRibbon(settings, group, actions) {
  const key = 'orbitalnote-ribbon-v1';
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
  const hidden = new Set(Array.isArray(saved?.hidden) ? saved.hidden : []);
  const custom = new Set(Array.isArray(saved?.custom) ? saved.custom.filter(id => actions.some(action => action.id === id)) : []);
  const persist = () => localStorage.setItem(key, JSON.stringify({ hidden: [...hidden], custom: [...custom] }));
  const names = { agenda: 'Agenda', calendar: 'Calendar', search: 'Search', tags: 'Tags', 'open-daily-note': 'Journal' };
  for (const button of group.children) {
    const id = button.dataset.view || button.dataset.ribbonCommand;
    const label = document.createElement('label'), toggle = document.createElement('input');
    toggle.type = 'checkbox'; toggle.checked = !hidden.has(id); button.hidden = !toggle.checked;
    toggle.addEventListener('change', () => {
      button.hidden = !toggle.checked;
      if (toggle.checked) hidden.delete(id); else hidden.add(id);
      persist();
    });
    label.append(toggle, ' ' + names[id]); settings.querySelector('[data-ribbon-toggles]').append(label);
  }
  const select = settings.querySelector('select'), add = settings.querySelector('[data-ribbon-add]');
  const list = settings.querySelector('[data-ribbon-custom]');
  for (const action of [...actions].sort((a, b) => a.label.localeCompare(b.label))) select.add(new Option(action.label, action.id));
  function render() {
    group.querySelectorAll('[data-custom]').forEach(button => button.remove());
    list.replaceChildren();
    for (const id of custom) {
      const { label } = actions.find(action => action.id === id);
      const button = document.createElement('button');
      button.className = 'icon-button'; button.dataset.ribbonCommand = id; button.dataset.custom = '';
      button.title = label; button.setAttribute('aria-label', label);
      button.textContent = label.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
      group.append(button);
      const row = document.createElement('div'), remove = document.createElement('button');
      row.className = 'setting'; remove.textContent = 'Remove'; remove.setAttribute('aria-label', `Remove ${label}`);
      remove.addEventListener('click', () => { custom.delete(id); persist(); render(); add.focus(); });
      row.append(`${button.textContent} · ${label}`, remove); list.append(row);
    }
    for (const option of select.options) option.disabled = custom.has(option.value);
    select.selectedIndex = [...select.options].findIndex(option => !option.disabled);
    add.disabled = select.disabled = select.selectedIndex < 0;
    select.dispatchEvent(new Event('picker-sync'));
  }
  add.addEventListener('click', () => { custom.add(select.value); persist(); render(); });
  render();
}
