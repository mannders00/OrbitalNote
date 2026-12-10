export function propertyLabel(key) {
  if (key === 'ID') return 'ID';
  if (key === 'CUSTOM_ID') return 'Custom ID';
  return key.charAt(0).toUpperCase() + key.slice(1).toLowerCase().replaceAll('_', ' ');
}
