package main

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"sync"
	"time"

	"github.com/mannders00/OrbitalNote/internal/syncclient"
	"github.com/mannders00/OrbitalNote/internal/workspace"
)

const hostedSyncURL = "https://sync.orbitalnote.org"

// Credentials always travel to their saved origin, never a newly selected server.
func savedSyncAPI(credentials syncCredentials) (*syncclient.API, error) {
	return syncclient.NewAPI(credentials.Server, credentials.Token)
}

type syncCredentials struct {
	Server, Token, Recovery string
	Folder                  string
	Ready                   bool
}
type syncStatus struct {
	Folder      bool   `json:"folder"`
	Server      string `json:"server"`
	SignedIn    bool   `json:"signedIn"`
	Connected   bool   `json:"connected"`
	Message     string `json:"message"`
	LastSuccess string `json:"lastSuccess"`
	Used        int64  `json:"used"`
	Quota       int64  `json:"quota"`
}
type syncLogin struct {
	Token string `json:"token"`
	Code  string `json:"code"`
	URL   string `json:"url"`
}
type syncManager struct {
	mu          sync.Mutex
	statusMu    sync.Mutex
	ws          *workspace.Service
	engine      *syncclient.Engine
	credentials syncCredentials
	pending     *syncclient.API
	status      syncStatus
	loadedKey   string
	ctx         context.Context
	cancel      context.CancelFunc
}

func newSyncManager(ws *workspace.Service) *syncManager {
	ctx, cancel := context.WithCancel(context.Background())
	return &syncManager{ws: ws, ctx: ctx, cancel: cancel, status: syncStatus{Message: "Sync is not connected."}}
}
func (m *syncManager) message(text string) {
	m.statusMu.Lock()
	m.status.Message = text
	m.statusMu.Unlock()
}
func syncDirectory() (string, error) {
	p, err := preferencePath()
	if err != nil {
		return "", err
	}
	dir := filepath.Join(filepath.Dir(p), "sync")
	return dir, os.MkdirAll(dir, 0700)
}
func (m *syncManager) store() error {
	dir, err := syncDirectory()
	if err != nil {
		return err
	}
	key := m.loadedKey
	if key == "" {
		return errors.New("open a workspace first")
	}
	if key != m.ws.Status().Key {
		return errors.New("workspace changed while configuring Sync; retry in the current folder")
	}
	marker := filepath.Join(dir, key+".enabled")
	if m.credentials.Folder != "" && m.credentials.Token == "" {
		// This connection only needs a URL and a public workspace identifier.
		b, err := json.Marshal(folderConnection{Server: m.credentials.Server, Folder: m.credentials.Folder})
		if err != nil {
			return err
		}
		return writePreference(marker, b)
	}
	b, err := json.Marshal(m.credentials)
	if err != nil {
		return err
	}
	if err = secureSyncSet(key, string(b)); err != nil {
		return err
	}
	// Only this non-secret marker is on disk; credentials stay in Keychain/Keystore.
	return writePreference(marker, []byte("1\n"))
}

type folderConnection struct{ Server, Folder string }

func (m *syncManager) connectEngine() error {
	if m.credentials.Folder != "" {
		api, err := syncclient.NewFolderAPI(m.credentials.Server, m.credentials.Token)
		if err != nil {
			return err
		}
		dir, err := syncDirectory()
		if err != nil {
			return err
		}
		name := workspace.Revision([]byte(api.URL + "\nfolder:" + m.credentials.Folder + "\n" + m.loadedKey))
		m.engine, err = syncclient.NewFolderEngine(api, m.credentials.Folder, m.ws, filepath.Join(dir, name+".json"))
		if err != nil {
			return err
		}
		m.statusMu.Lock()
		m.status.Connected, m.status.Folder = true, true
		m.statusMu.Unlock()
		return nil
	}
	if m.credentials.Recovery == "" || !m.credentials.Ready {
		return nil
	}
	api, err := savedSyncAPI(m.credentials)
	if err != nil {
		return err
	}
	keys, err := syncclient.ParseRecovery(m.credentials.Recovery)
	if err != nil {
		return err
	}
	dir, err := syncDirectory()
	if err != nil {
		return err
	}
	name := workspace.Revision([]byte(api.URL + "\n" + keys.Vault + "\n" + m.ws.Status().Key))
	e, err := syncclient.NewEngine(api, keys, m.ws, filepath.Join(dir, name+".json"))
	if err != nil {
		return err
	}
	m.engine = e
	m.statusMu.Lock()
	m.status.Connected = true
	m.statusMu.Unlock()
	return nil
}
func (m *syncManager) load() error {
	key := m.ws.Status().Key
	if key == m.loadedKey {
		return nil
	}
	m.engine = nil
	m.pending = nil
	m.credentials = syncCredentials{}
	m.statusMu.Lock()
	m.status = syncStatus{Message: "Sync is not connected."}
	m.statusMu.Unlock()
	if key == "" {
		m.loadedKey = key
		return nil
	}
	dir, err := syncDirectory()
	if err != nil {
		return err
	}
	marker, err := os.ReadFile(filepath.Join(dir, key+".enabled"))
	if errors.Is(err, os.ErrNotExist) {
		m.loadedKey = key
		return nil
	} else if err != nil {
		return err
	}
	if string(marker) == "1\n" {
		value, err := secureSyncGet(key)
		if err != nil {
			return err
		}
		if err = json.Unmarshal([]byte(value), &m.credentials); err != nil {
			return err
		}
	} else {
		var conn folderConnection
		if err := json.Unmarshal(marker, &conn); err != nil || conn.Folder == "" || conn.Server == "" {
			return errors.New("invalid saved folder connection")
		}
		m.credentials = syncCredentials{Server: conn.Server, Folder: conn.Folder}
	}
	m.loadedKey = key
	m.statusMu.Lock()
	m.status.Server = m.credentials.Server
	m.status.SignedIn = m.credentials.Token != "" || m.credentials.Folder != ""
	m.status.Folder = m.credentials.Folder != ""
	m.statusMu.Unlock()
	// A damaged sync checkpoint must not prevent exporting the recovery key.
	return m.connectEngine()
}
func (m *syncManager) run() {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-m.ctx.Done():
			return
		case <-ticker.C:
			if !syncForeground() {
				continue
			}
			m.mu.Lock()
			err := m.load()
			if err == nil && m.engine != nil {
				err = m.engine.Tick(m.ctx)
				if err == nil {
					m.statusMu.Lock()
					m.status.LastSuccess = time.Now().Format(time.RFC3339)
					m.status.Used = m.engine.Used
					m.status.Quota = m.engine.Quota
					m.status.Message = "Up to date"
					m.statusMu.Unlock()
				}
			}
			if err != nil {
				m.message(err.Error())
			}
			m.mu.Unlock()
		}
	}
}
func (h *Host) SyncStatus() syncStatus {
	h.sync.statusMu.Lock()
	defer h.sync.statusMu.Unlock()
	return h.sync.status
}
func (h *Host) SyncStart() (syncLogin, error) {
	return h.SyncStartServer(hostedSyncURL)
}

func (h *Host) SyncFolder(origin, key string) error {
	m := h.sync
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := m.load(); err != nil {
		return err
	}
	if m.loadedKey == "" || m.credentials.Token != "" || m.credentials.Folder != "" || m.pending != nil {
		return errors.New("open a local folder and disconnect any existing sync service first")
	}
	api, err := syncclient.NewFolderAPI(origin, key)
	if err != nil {
		return err
	}
	manifest, err := api.FolderManifest(m.ctx, "")
	if err != nil {
		return err
	}
	m.credentials = syncCredentials{Server: api.URL, Token: key, Folder: manifest.Folder}
	if err = m.store(); err != nil {
		m.credentials = syncCredentials{}
		return err
	}
	m.statusMu.Lock()
	m.status.Server, m.status.SignedIn, m.status.Folder = api.URL, true, true
	m.statusMu.Unlock()
	return m.connectEngine()
}

func (h *Host) SyncStartServer(origin string) (syncLogin, error) {
	m := h.sync
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := m.load(); err != nil {
		return syncLogin{}, err
	}
	if m.credentials.Folder != "" || m.credentials.Token != "" {
		return syncLogin{}, errors.New("disconnect the current Sync workspace before changing accounts")
	}
	if m.ws.Status().Key == "" {
		return syncLogin{}, errors.New("open a notebook before signing in to Sync")
	}
	m.pending = nil
	api, err := syncclient.NewAPI(origin, "")
	if err != nil {
		return syncLogin{}, err
	}
	var login syncLogin
	if err = api.Request(m.ctx, "POST", "/api/device/start", map[string]string{"label": "OrbitalNote on " + runtime.GOOS}, &login); err != nil {
		return login, err
	}
	api.Token = login.Token
	m.pending = api
	// Do not expose the device bearer credential through the frontend bridge.
	login.Token = ""
	return login, nil
}
func (h *Host) SyncFinish() error {
	m := h.sync
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := m.load(); err != nil {
		return err
	}
	if m.pending == nil {
		return errors.New("start sign-in first")
	}
	var result struct {
		Approved bool `json:"approved"`
	}
	if err := m.pending.Request(m.ctx, "POST", "/api/device/poll", map[string]string{"token": m.pending.Token}, &result); err != nil {
		return err
	}
	if !result.Approved {
		return errors.New("approve the device code on the website first")
	}
	m.credentials = syncCredentials{Server: m.pending.URL, Token: m.pending.Token}
	if err := m.store(); err != nil {
		return err
	}
	m.pending = nil
	m.statusMu.Lock()
	m.status.Server = m.credentials.Server
	m.status.SignedIn = true
	m.status.Message = "Signed in. Create an encrypted workspace or enter its recovery key."
	m.statusMu.Unlock()
	return nil
}
func (h *Host) SyncCreate() (string, error) {
	m := h.sync
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := m.load(); err != nil {
		return "", err
	}
	if m.credentials.Token == "" {
		return "", errors.New("sign in first")
	}
	if m.engine != nil {
		return "", errors.New("a Sync workspace is already connected")
	}
	api, err := savedSyncAPI(m.credentials)
	if err != nil {
		return "", err
	}
	var existing syncclient.Vault
	if err = api.Request(m.ctx, "GET", "/api/vault", nil, &existing); err != nil {
		return "", err
	}
	// Save the recovery key securely BEFORE creating anything remote, so a
	// dropped response or app crash cannot orphan an inaccessible workspace.
	var keys *syncclient.Keys
	if m.credentials.Recovery != "" {
		keys, err = syncclient.ParseRecovery(m.credentials.Recovery)
	} else {
		keys, err = syncclient.NewKeys()
	}
	if err != nil {
		return "", err
	}
	if existing.ID != "" {
		if existing.ID != keys.Vault {
			return "", errors.New("this account already has a workspace; enter its recovery key")
		}
		if err = keys.Verify(existing.Check); err != nil {
			return "", err
		}
	} else {
		m.credentials.Recovery = keys.Recovery()
		if err = m.store(); err != nil {
			return "", err
		}
		v := syncclient.Vault{ID: keys.Vault, Check: keys.Check()}
		if err = api.Request(m.ctx, "POST", "/api/vault", v, &existing); err != nil {
			return "", err
		}
	}
	m.credentials.Ready = true
	if err = m.store(); err != nil {
		return "", err
	}
	if err = m.connectEngine(); err != nil {
		return "", err
	}
	m.message("Connected. Save the recovery key before adding another device.")
	return keys.Recovery(), nil
}
func (h *Host) SyncConnect(recovery string) error {
	m := h.sync
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := m.load(); err != nil {
		return err
	}
	if m.credentials.Token == "" {
		return errors.New("sign in first")
	}
	if m.engine != nil {
		return errors.New("disconnect before connecting another encrypted workspace")
	}
	keys, err := syncclient.ParseRecovery(recovery)
	if err != nil {
		return err
	}
	api, err := savedSyncAPI(m.credentials)
	if err != nil {
		return err
	}
	var v syncclient.Vault
	if err = api.Request(m.ctx, "GET", "/api/vault", nil, &v); err != nil {
		return err
	}
	if v.ID != keys.Vault {
		return errors.New("recovery key is for a different account's workspace")
	}
	if err = keys.Verify(v.Check); err != nil {
		return err
	}
	m.credentials.Recovery = keys.Recovery()
	m.credentials.Ready = true
	if err = m.store(); err != nil {
		return err
	}
	if err = m.connectEngine(); err != nil {
		return err
	}
	m.message("Connected. Reconciling local and encrypted remote notes…")
	return nil
}
func (h *Host) SyncRecovery() (string, error) {
	m := h.sync
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := m.load(); err != nil {
		return "", err
	}
	if m.credentials.Recovery == "" {
		return "", errors.New("no encryption key on this device")
	}
	return m.credentials.Recovery, nil
}
func (h *Host) SyncDisconnect() error {
	m := h.sync
	m.mu.Lock()
	defer m.mu.Unlock()
	key := m.ws.Status().Key
	dir, err := syncDirectory()
	if err != nil {
		return err
	}
	m.engine = nil
	m.pending = nil
	m.statusMu.Lock()
	m.status.Connected = false
	m.statusMu.Unlock()
	if err = os.Remove(filepath.Join(dir, key+".enabled")); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	if m.credentials.Folder == "" || m.credentials.Token != "" {
		if err = secureSyncDelete(key); err != nil {
			return err
		}
	}
	m.credentials = syncCredentials{}
	m.statusMu.Lock()
	m.status = syncStatus{Message: "Disconnected. Local files and recovery checkpoints were kept."}
	m.statusMu.Unlock()
	return nil
}
