package syncclient

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/mannders00/OrbitalNote/internal/workspace"
)

// scripts/workspaces-smoke.mjs approves three devices across two accounts and vaults.
func TestDashboardPair(t *testing.T) {
	if os.Getenv("ORBITAL_TEST_OWNER") == "" {
		t.Skip("run scripts/workspaces-smoke.mjs against the local dashboard")
	}
	ctx := context.Background()
	newDevice := func(owner bool) *Engine {
		key := "ORBITAL_TEST_EDITOR"
		if owner {
			key = "ORBITAL_TEST_OWNER"
		}
		server := os.Getenv("DASHBOARD_URL")
		if !strings.HasPrefix(server, "http://127.0.0.1:") {
			t.Fatal("test server must be local")
		}
		api, err := NewAPI(server, os.Getenv(key))
		if err != nil {
			t.Fatal(err)
		}
		var login struct {
			Approved, Confirmed, Initialized bool
			WorkspaceID                      string `json:"workspace_id"`
			Envelope                         string
		}
		if err = api.Request(ctx, "POST", "/api/device/poll", map[string]string{"token": api.Token}, &login); err != nil ||
			!login.Approved || !login.Initialized || !login.Confirmed {
			t.Fatal("device was not approved", err)
		}
		var keys *Keys
		if owner {
			keys, err = ParseRecovery(os.Getenv("ORBITAL_TEST_KEY"))
		} else {
			keys, err = OpenInvitation(os.Getenv("ORBITAL_TEST_INVITE"), login.WorkspaceID, login.Envelope)
		}
		if err != nil {
			t.Fatal(err)
		}
		if !owner {
			if keys.Recovery() != "" {
				t.Fatal("invitation exposed the owner recovery key")
			}
			keys, err = ParseMemberAccess(keys.MemberAccess())
			if err != nil {
				t.Fatal(err)
			}
		}
		ws := workspace.NewService()
		t.Cleanup(ws.Close)
		if _, err = ws.Open(t.TempDir()); err != nil {
			t.Fatal(err)
		}
		e, err := NewEngine(api, keys, ws, filepath.Join(t.TempDir(), "journal"))
		if err != nil {
			t.Fatal(err)
		}
		return e
	}
	desktop, phone := newDevice(true), newDevice(false)
	tick := func(e *Engine) {
		t.Helper()
		if err := e.Tick(ctx); err != nil {
			t.Fatal(err)
		}
	}
	tick(desktop)
	tick(phone)
	// The owner chose another vault for a third device. Its initialization
	// and confirmation must have no effect on the first two devices.
	personal, err := NewAPI(desktop.API.URL, os.Getenv("ORBITAL_TEST_PERSONAL"))
	if err != nil {
		t.Fatal(err)
	}
	var v Vault
	if err = personal.Request(ctx, "GET", "/api/vault", nil, &v); err != nil || v.ID != "" {
		t.Fatal("fresh vault returned another workspace", err)
	}
	keys, err := ParseRecovery(os.Getenv("ORBITAL_TEST_PERSONAL_KEY"))
	if err != nil {
		t.Fatal(err)
	}
	if err = personal.Request(ctx, "POST", "/api/vault", Vault{ID: keys.Vault, Check: keys.Check()}, &v); err != nil ||
		v.ID != keys.Vault || keys.Verify(v.Check) != nil || desktop.Keys.Verify(v.Check) == nil {
		t.Fatal("new vault did not have independent encryption", err)
	}
	var denied *APIError
	if err = personal.Request(ctx, "POST", "/api/commit", Commit{}, nil); !errors.As(err, &denied) || denied.Status != 403 {
		t.Fatal("device uploaded before confirming recovery", err)
	}
	if err = personal.Request(ctx, "POST", "/api/device/confirm", struct{}{}, nil); err != nil {
		t.Fatal(err)
	}
	if err = personal.Request(ctx, "GET", "/api/revisions/1", nil, nil); !errors.As(err, &denied) || denied.Status != 404 {
		t.Fatal("could read another vault's revision", err)
	}
	ws := workspace.NewService()
	t.Cleanup(ws.Close)
	s, err := ws.Open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	laptop, err := NewEngine(personal, keys, ws, filepath.Join(t.TempDir(), "journal"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err = ws.Save(s.ID, "PrivateCanary.org", "Personal", ""); err != nil {
		t.Fatal(err)
	}
	for _, p := range []string{workspace.SettingsFile, "OrbitalNote-settings.org"} {
		if _, err = ws.Save(s.ID, p, "Never publish settings", ""); err != nil {
			t.Fatal(err)
		}
	}
	tick(laptop)
	tick(desktop)
	for e, text := range map[*Engine]string{desktop: "Desktop", phone: "Phone"} {
		id := e.Workspace.Status().ID
		n, err := e.Workspace.Read(id, "PrivateCanary.org")
		if err != nil || n.Source != "* PrivateCanary one\n" {
			t.Fatal("restored browser edit not received", err)
		}
		if _, err := e.Workspace.Save(id, n.Path, text, n.Revision); err != nil {
			t.Fatal(err)
		}
	}
	tick(desktop)
	phone, err = NewEngine(phone.API, phone.Keys, phone.Workspace, phone.Journal)
	if err != nil {
		t.Fatal(err)
	}
	tick(phone)
	tick(desktop)
	for _, e := range []*Engine{desktop, phone} {
		s := e.Workspace.Status()
		found := map[string]bool{}
		for _, f := range s.Files {
			n, err := e.Workspace.Read(s.ID, f.Path)
			if err != nil {
				t.Fatal(err)
			}
			found[n.Source] = true
		}
		if !found["Phone"] || !found["Desktop"] {
			t.Fatal("a concurrent edit was lost")
		}
	}
}
