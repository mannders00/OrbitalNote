//go:build !android && !ios

package main

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/mannders00/OrbitalNote/internal/workspace"
)

func TestDesktopLaunchRemembersLastOpenedFolder(t *testing.T) {
	config := t.TempDir()
	for _, name := range []string{"HOME", "XDG_CONFIG_HOME", "AppData"} {
		t.Setenv(name, config)
	}
	args := os.Args
	t.Cleanup(func() { os.Args = args })
	first, second := t.TempDir(), t.TempDir()
	open := func(args ...string) (*workspace.Service, error) {
		os.Args = append([]string{"OrbitalNote"}, args...)
		s := workspace.NewService()
		t.Cleanup(s.Close)
		return s, openInitialWorkspace(s)
	}
	original, err := open(first)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := open(second); err != nil {
		t.Fatal(err)
	}
	if _, err := open(filepath.Join(config, "missing")); err == nil {
		t.Fatal("opened missing folder")
	}
	reopened, err := open()
	if err != nil {
		t.Fatal(err)
	}
	if original.Status().Key != workspace.Revision([]byte(first)) || reopened.Status().Key != workspace.Revision([]byte(second)) {
		t.Fatal("original window or next launch has the wrong workspace")
	}
}
