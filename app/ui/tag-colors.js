export const tagPalette = [
  ['Blue', '#75adf5'], ['Teal', '#66bcb3'], ['Green', '#8cba80'], ['Gold', '#d3b16c'],
  ['Orange', '#d69b75'], ['Rose', '#cd879b'], ['Violet', '#aa96d5'], ['Slate', '#97a9bd'],
];

export function defaultTagColor(name) {
  let hash = 0;
  for (const ch of name) hash = (Math.imul(hash, 31) + ch.codePointAt(0)) >>> 0;
  return tagPalette[hash % tagPalette.length][1];
}

// Use the same CSS property in the editor and the preview. Changing a swatch
// updates mounted notes without rebuilding their DOM or disturbing the cursor.
export function tagVariable(name) {
  return '--note-tag-' + [...name].map(ch => ch.codePointAt(0).toString(16)).join('-');
}

export function tagInk(name) {
  return `var(${tagVariable(name)}, ${defaultTagColor(name)})`;
}
