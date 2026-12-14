import { escapeHTML as esc } from './editor.js';

const external = /^(https?:\/\/|mailto:)/i;

// Local Org links are workspace operations, never relative HTTP URLs. Keep
// them out of navigable hrefs even for middle-click and "Open in new tab".
export function noteFragment(html, published = false) {
  const template = document.createElement('template');
  template.innerHTML = html;
  for (const link of template.content.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href');
    if (published) {
      if (!/^https?:\/\//i.test(href)) link.removeAttribute('href');
      link.rel = 'noreferrer noopener';
    } else if (!href.startsWith('#') && !external.test(href)) {
      link.dataset.noteLink = href;
      link.setAttribute('href', '#');
    }
  }
  return template.content;
}

export function taskTitleHTML(title, path) {
  let html = '', end = 0;
  for (const match of title.matchAll(/\[\[([^\]\n]+)\](?:\[([^\]\n]*)\])?\]/g)) {
    html += esc(title.slice(end, match.index));
    const target = match[1], label = match[2] || target.replace(/^file:/, '').split('/').pop().replace(/\.org$/i, '');
    html += /^(https?:|mailto:|file:)/i.test(target) || !/^[a-z][a-z\d+.-]*:/i.test(target)
      ? `<a href="${external.test(target) ? esc(target) : '#'}" data-task-link="${esc(target)}" data-link-source="${esc(path)}">${esc(label)}</a>` : esc(label);
    end = match.index + match[0].length;
  }
  return html + esc(title.slice(end));
}
