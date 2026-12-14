package main

import (
	"encoding/json"
	"os"
	"path/filepath"
)

// Store only local folder identities here. Credentials stay in the keychain.
type preferences struct {
	Workspace string   `json:"workspace"`
	Recent    []string `json:"recent,omitempty"`
}

func preferencePath() (string, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(dir, "OrbitalNote", "preferences.json"), nil
}
func lastWorkspace() string { return readPreferences().Workspace }
func readPreferences() preferences {
	p, err := preferencePath()
	if err != nil {
		return preferences{}
	}
	b, err := os.ReadFile(p)
	if err != nil {
		return preferences{}
	}
	var prefs preferences
	if json.Unmarshal(b, &prefs) != nil {
		return preferences{}
	}
	return prefs
}
func rememberWorkspace(folder string) error {
	p, err := preferencePath()
	if err != nil {
		return err
	}
	if err = os.MkdirAll(filepath.Dir(p), 0700); err != nil {
		return err
	}
	previous := readPreferences()
	recent := []string{folder}
	for _, other := range append([]string{previous.Workspace}, previous.Recent...) {
		if other != "" && other != folder && other != recent[len(recent)-1] && len(recent) < 10 {
			recent = append(recent, other)
		}
	}
	b, err := json.MarshalIndent(preferences{Workspace: folder, Recent: recent}, "", "  ")
	if err != nil {
		return err
	}
	return writePreference(p, b)
}
func writePreference(p string, b []byte) error {
	f, err := os.CreateTemp(filepath.Dir(p), ".preferences-")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	if _, err = f.Write(b); err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	return os.Rename(f.Name(), p)
}
