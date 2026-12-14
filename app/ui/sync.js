import { syncCall, openExternal, native } from './api.js';

export function setupSyncSettings(settings) {
  const find = id => settings.querySelector('#' + id);
  const controls = find('sync-controls');
  if (!native) {
    controls.hidden = true;
    find('sync-status').textContent = document.body.dataset.cloudStatus
      ? 'Encrypted web session. Manage billing, members and devices in OrbitalNote Workspaces.'
      : 'Manage folder sync in the native app or with orbitalnote-daemon on the computer that stores your notes.';
    return;
  }
  find('sync-provider').replaceChildren(
    new Option('OrbitalNote Workspaces', 'workspaces'),
    new Option('Original preview · single vault', 'hosted'),
    new Option('Trusted folder daemon', 'folder'),
    new Option('Self-hosted encrypted server', 'self-hosted'),
  );
  let busy = false, checking = false, awaitingApproval = false;
  const message = find('sync-action-message');
  const hostedURL = 'https://sync.orbitalnote.org';
  const workspacesURL = hostedURL + '/workspaces';
  const genericInstructions = find('sync-instructions').textContent;
  let workspaceId = '';
  let savedServer = '';
  let needsFolderKey = false;
  function selectedServer() {
    const provider = find('sync-provider').value;
    const value = savedServer || (provider === 'workspaces' ? workspacesURL : provider === 'hosted' ? hostedURL : find('sync-server').value.trim());
    const url = new URL(value);
    const path = url.pathname.replace(/\/+$/, '');
    if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) || url.username || url.password || (path && path !== '/workspaces') || url.search || url.hash) throw new Error('Enter an HTTPS server address, such as https://sync.example.com');
    return url.origin + path;
  }
  function updateProvider() {
    const folder = find('sync-provider').value === 'folder';
    const custom = find('sync-provider').value === 'self-hosted';
    const managed = find('sync-provider').value === 'workspaces';
    find('sync-guide').textContent = managed ? 'Choose or create a vault in your browser. US$5/month per vault you own, including web editing, extra devices and collaborators. Use one local folder per vault.' : folder ? 'Enter the address of your own folder daemon. Named members can use their personal key.' : 'Sync this local folder across desktop and mobile.';
    find('sync-server-field').hidden = !custom && !folder;
    find('sync-folder-field').hidden = !folder || !!savedServer || !needsFolderKey;
    find('sync-account').hidden = folder;
    find('sync-start').textContent = folder ? 'Connect folder' : custom ? 'Sign in to your server' : managed ? 'Sign in and choose a vault' : 'Sign in to original preview';
    find('sync-account').textContent = workspaceId ? 'Open workspace & billing' : managed ? 'Workspaces & billing' : custom ? 'Create account / manage devices' : 'Create account / manage subscription';
  }
  function clearFolderKey() {
    needsFolderKey = false;
    find('sync-folder-key').value = '';
    updateProvider();
  }
  find('sync-provider').addEventListener('change', clearFolderKey);
  find('sync-server').addEventListener('input', clearFolderKey);
  async function refresh() {
    if (checking) return;
    checking = true;
    try {
      const status = await syncCall('Status');
      workspaceId = status.workspaceId || '';
      savedServer = status.signedIn ? status.server : '';
      if (savedServer) {
        find('sync-provider').value = status.folder ? 'folder' : savedServer === workspacesURL ? 'workspaces' : savedServer === hostedURL ? 'hosted' : 'self-hosted';
        find('sync-server').value = [hostedURL, workspacesURL].includes(savedServer) ? '' : savedServer;
      }
      find('sync-provider').disabled = find('sync-server').disabled = busy || status.signedIn || awaitingApproval;
      updateProvider();
      find('sync-status').textContent = (status.workspace ? status.workspace + ' · ' : '') + status.message;
      const usage = status.connected && !status.folder ? `${(status.used / 1e6).toFixed(2)} MB / ${(status.quota / 1e9).toFixed(0)} GB (includes history)` : '';
      const checked = status.connected && status.lastSuccess ? 'Last checked ' + new Date(status.lastSuccess).toLocaleTimeString() : '';
      find('sync-usage').textContent = [usage, checked].filter(Boolean).join(' · ');
      find('sync-workspace-setup').hidden = !status.signedIn || status.connected || status.folder || status.needsBackup;
      find('sync-recovery').hidden = !status.hasRecovery;
      find('sync-create').hidden = !!status.initialized;
      find('sync-existing').hidden = !!workspaceId && !status.initialized;
      find('sync-confirm').hidden = !status.needsBackup;
      find('sync-join-label').textContent = status.invited ? 'Private invitation link' : 'Recovery key from your first device';
      find('sync-instructions').textContent = !workspaceId ? genericInstructions : status.initialized ? 'Connecting combines notes in this folder with the selected vault. Conflicting versions are kept.' : 'Create a key on this device to encrypt this folder. You’ll need it on your other devices.';
      find('sync-disconnect').hidden = !status.signedIn && !awaitingApproval;
      find('sync-finish').hidden = !awaitingApproval;
      find('sync-create').disabled = busy || !status.signedIn || status.connected;
      find('sync-connect').disabled = busy || !status.signedIn || status.connected;
      find('sync-recovery').disabled = busy || !status.signedIn;
      find('sync-disconnect').disabled = busy;
      find('sync-start').disabled = busy || status.signedIn || awaitingApproval;
      find('sync-finish').disabled = busy;
    } catch (e) { find('sync-status').textContent = e.message || String(e); }
    finally { checking = false; }
  }
  function action(id, handler) {
    find(id).addEventListener('click', async () => {
      if (busy) return;
      busy = true; message.textContent = ''; void refresh();
      try { await handler(); } catch (e) { message.textContent = e.message || String(e); }
      finally { busy = false; await refresh(); }
    });
  }
  function showKey(key) {
    find('sync-key').value = key;
    find('sync-key-dialog').showModal();
    find('sync-key').select();
  }
  find('sync-key-dialog').addEventListener('close', () => { find('sync-key').value = ''; });
  action('sync-account', () => openExternal(selectedServer() + (workspaceId ? `/${encodeURIComponent(workspaceId)}/` : '/')));
  action('sync-confirm', () => syncCall('ConfirmBackup'));
  action('sync-start', async () => {
    if (find('sync-provider').value === 'folder') {
      const key = find('sync-folder-key');
      try {
        await syncCall('Folder', find('sync-server').value.trim(), needsFolderKey ? key.value.trim() : '');
      } catch (e) {
        if (String(e.message || e).includes('owner key')) {
          needsFolderKey = true; updateProvider(); key.focus();
        }
        throw e;
      }
      clearFolderKey(); return;
    }
    const login = await syncCall('StartServer', selectedServer());
    awaitingApproval = true;
    find('sync-code').textContent = `Device code: ${login.code}. Approve this code in your browser, then return here. Sign-in will finish automatically.`;
    await openExternal(login.url);
  });
  async function finishSignIn() {
    await syncCall('Finish'); awaitingApproval = false;
    find('sync-code').textContent = '';
    message.textContent = '';
  }
  action('sync-finish', finishSignIn);
  action('sync-create', async () => showKey(await syncCall('Create')));
  action('sync-connect', async () => {
    await syncCall('Connect', find('sync-join-key').value.trim());
    find('sync-join-key').value = '';
  });
  action('sync-recovery', async () => showKey(await syncCall('Recovery')));
  action('sync-disconnect', async () => { await syncCall('Disconnect'); awaitingApproval = false; find('sync-code').textContent = ''; find('sync-join-key').value = ''; });
  void refresh();
  setInterval(async () => {
    if (document.hidden || !settings.isConnected || settings.hidden) return;
    if (awaitingApproval && !busy) {
      busy = true;
      try { await finishSignIn(); }
      catch (e) {
        const text = e.message || String(e);
        if (!text.includes('approve the device code on the website first')) {
          awaitingApproval = false; find('sync-code').textContent = '';
          message.textContent = `${text}. Choose Sign in to try again.`;
        }
      } finally { busy = false; }
    }
    void refresh();
  }, 2000);
}
