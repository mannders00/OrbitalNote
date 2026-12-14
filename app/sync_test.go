package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"github.com/mannders00/OrbitalNote/internal/syncclient"
	"github.com/mannders00/OrbitalNote/internal/workspace"
)

func TestFolderChangeInterruptsSyncRequest(t *testing.T) {
	requested := make(chan struct{}, 1)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.Copy(io.Discard, r.Body)
		requested <- struct{}{}
		<-r.Context().Done()
	}))
	defer server.Close()
	ws := workspace.NewService()
	defer ws.Close()
	s, err := ws.Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	api, err := syncclient.NewFolderAPI(server.URL, "")
	if err != nil {
		t.Fatal(err)
	}
	m := newSyncManager(ws)
	m.loadedKey = s.Key
	m.engine, err = syncclient.NewFolderEngine(api, "remote", ws, filepath.Join(t.TempDir(), "checkpoint"))
	if err != nil {
		t.Fatal(err)
	}
	done := make(chan struct{})
	go func() { defer close(done); m.run() }()
	defer func() { m.cancel(); <-done }()
	if _, err := ws.Save(s.ID, "new.org", "* New note", ""); err != nil {
		t.Fatal(err)
	}
	select {
	case <-requested:
	case <-time.After(1500 * time.Millisecond):
		t.Fatal("a local save did not wake sync before the next scheduled poll")
	}
	switched := make(chan struct{})
	go func() {
		m.lockWorkspaceChange()
		defer m.mu.Unlock()
		m.engine = nil
		close(switched)
	}()
	select {
	case <-switched:
	case <-time.After(2 * time.Second):
		t.Fatal("folder switch waited for the network timeout")
	}
	if m.tickCtx.Err() != nil || m.ctx.Err() != nil {
		t.Fatal("switch canceled future sync")
	}
}

func TestSavedSyncCredentials(t *testing.T) {
	for _, origin := range []string{hostedSyncURL, workspacesURL, "https://notes.example.com", "http://127.0.0.1:8090"} {
		api, err := savedSyncAPI(syncCredentials{Server: origin + "/", Token: "saved-device-token"})
		if err != nil || api.URL != origin || api.Token != "saved-device-token" {
			t.Fatalf("saved connection was not preserved: %v", err)
		}
	}
	for _, origin := range []string{"", "http://notes.example.com", "https://notes.example.com/path", "https://user:pass@notes.example.com"} {
		if _, err := savedSyncAPI(syncCredentials{Server: origin, Token: "other-service-token"}); err == nil {
			t.Fatalf("accepted credentials from %q", origin)
		}
	}
}
