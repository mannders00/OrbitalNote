// The only module aware of the native bridge. No frontend framework or bundler.
const native = !['http:', 'https:'].includes(location.protocol) || location.hostname === 'wails.localhost' || !!window.wails;
let runtime;
async function wails() { return runtime ||= await import('/wails/runtime.js'); }
const args = {
  Status: q => [], Open: q => [q.path], Read: q => [q.id, q.path],
  Image: q => [q.id, q.path],
  Save: q => [q.id, q.path, q.source, q.revision], Preview: q => [q.source],
  Mkdir: q => [q.id, q.path], Rename: q => [q.id, q.path, q.to],
  Remove: q => [q.id, q.path, q.revision], Search: q => [q.id, q.query],
  Backlinks: q => [q.id, q.path], Agenda: q => [q.id],
  Calendar: q => [q.id],
  Tags: q => [q.id],
  Edit: q => [q.source, q.line, q.operation, q.value || ''],
  Reschedule: q => [q.id, q.path, q.revision, q.start, q.end, q.value],
};
export async function call(method, q = {}) {
  if (native) return (await wails()).Call.ByName(`github.com/mannders00/OrbitalNote/internal/workspace.Service.${method}`, ...args[method](q));
  const response = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ method, ...q }) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not complete operation');
  return result;
}
export async function recentWorkspaces() {
  return native ? (await (await wails()).Call.ByName('main.Host.RecentWorkspaces')) || [] : [];
}
export async function chooseWorkspace(reconnectOnly = false, recent = '') {
  if (!native) return null;
  try {
    if (recent) return await (await wails()).Call.ByName('main.Host.OpenRecent', recent);
    return await (await wails()).Call.ByName(reconnectOnly ? 'main.Host.ReconnectWorkspace' : 'main.Host.ChooseWorkspace');
  }
  catch (error) { throw new Error((error.message || String(error)).replace(/^Binding call failed:\s*Bound method returned an error:\s*/i, '')); }
}
export async function onClose(handler) { if (native) (await wails()).Events.On('workspace:request-close', handler); }
export async function onCloseTab(handler) { if (native) (await wails()).Events.On('workspace:close-tab', handler); }
export async function quit() { if (native) return (await wails()).Call.ByName('main.Host.Quit'); }
export async function zoomNative(direction) { if (native) return (await wails()).Call.ByName('main.Host.Zoom', direction); }
export async function centerWindowControls(height) { return (await wails()).Call.ByName('main.Host.CenterWindowControls', height); }
export async function syncCall(method, ...args) {
  if (!native) throw new Error('OrbitalNote Workspaces settings are available in the native desktop and Android apps.');
  if (!['Status', 'Start', 'StartServer', 'Folder', 'Finish', 'Create', 'Connect', 'ConfirmBackup', 'Recovery', 'Disconnect'].includes(method)) throw new Error('Unknown sync action');
  return (await wails()).Call.ByName(`main.Host.Sync${method}`, ...args);
}
export async function setNativeTheme(dark) {
  if (!native) return;
  if (window.OrbitalNoteAndroid) {
    const strip = document.querySelector('.tab-strip');
    if (!strip) return; // The first layout syncs again once its tabs are mounted.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const paint = canvas.getContext('2d');
    const chromeColor = element => {
      paint.fillStyle = dark ? '#1e1e1e' : '#fff';
      paint.fillRect(0, 0, 1, 1);
      for (const layer of [document.documentElement, element]) {
        paint.fillStyle = getComputedStyle(layer).backgroundColor;
        paint.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = paint.getImageData(0, 0, 1, 1).data;
      return (r << 16) | (g << 8) | b;
    };
    window.OrbitalNoteAndroid.setTheme(dark, chromeColor(strip), chromeColor(document.getElementById('ribbon')));
    return;
  }
  const shade = dark ? 30 : 255;
  return (await wails()).Window.SetBackgroundColour(shade, shade, shade, 255);
}
export async function openExternal(url) {
  if (!/^(https?:\/\/|mailto:)/i.test(url)) throw new Error('Unsupported link scheme');
  if (native && window.OrbitalNoteAndroid) {
    const error = window.OrbitalNoteAndroid.openURL(url);
    if (error) throw new Error(error);
    return;
  }
  if (native) return (await wails()).Call.ByName('main.Host.OpenURL', url);
  window.open(url, '_blank', 'noopener,noreferrer');
}
export { native };
