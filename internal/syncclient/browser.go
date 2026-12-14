package syncclient

import (
	"encoding/json"
	"errors"
	"fmt"
	"path"
	"strings"

	"github.com/mannders00/OrbitalNote/internal/workspace"
)

type browserEdit struct {
	Path, Source string
	Base         int64
	Deleted      bool
}

// Only unacknowledged changes are journaled in the browser. Encrypt paths,
// base revisions and contents together; never persist a decryption credential.
func (e *Engine) BrowserDraft(binding string) ([]byte, error) {
	if !e.volatile || binding == "" {
		return nil, errors.New("missing browser session")
	}
	s := e.Workspace.Status()
	local, err := e.Workspace.NoteRevisions(s.ID)
	if err != nil {
		return nil, err
	}
	var changes []browserEdit
	for p, hash := range local {
		base := e.state.Records[e.Keys.FileID(p)]
		if hash != base.Hash {
			n, err := e.Workspace.Read(s.ID, p)
			if err != nil {
				return nil, err
			}
			changes = append(changes, browserEdit{Path: p, Source: n.Source, Base: base.Remote})
		}
	}
	for _, base := range e.state.Records {
		if base.Hash != "" && local[base.Path] == "" {
			changes = append(changes, browserEdit{Path: base.Path, Deleted: true, Base: base.Remote})
		}
	}
	data, err := json.Marshal(changes)
	if err != nil {
		return nil, err
	}
	return e.Keys.aead.Seal(nil, nil, data, []byte("browser-draft/v1:"+binding)), nil
}

func (e *Engine) RecoverDraft(binding string, ciphertext []byte) error {
	if !e.volatile || binding == "" || (e.Role != "owner" && e.Role != "editor") {
		return errors.New("edit access required to recover pending changes")
	}
	var changes []browserEdit
	data, err := e.Keys.aead.Open(nil, nil, ciphertext, []byte("browser-draft/v1:"+binding))
	if err != nil || json.Unmarshal(data, &changes) != nil {
		return errors.New("cannot unlock pending browser changes")
	}
	id := e.Workspace.Status().ID
	for _, edit := range changes {
		if !validPath(edit.Path) {
			return errors.New("invalid pending path")
		}
		base := e.state.Records[e.Keys.FileID(edit.Path)]
		_, hash, err := e.read(id, edit.Path)
		if err != nil {
			return err
		}
		if edit.Deleted {
			// Never apply a delayed deletion over somebody else's edit.
			if base.Remote == edit.Base && hash == base.Hash && hash != "" {
				if err := e.Workspace.Remove(id, edit.Path, hash); err != nil {
					return err
				}
			}
			continue
		}
		source := []byte(edit.Source)
		want := workspace.Revision(source)
		if hash == want {
			continue
		}
		p := edit.Path
		if base.Remote != edit.Base || hash != base.Hash {
			stem := strings.TrimSuffix(p, path.Ext(p))
			if p == workspace.SettingsFile {
				stem = "OrbitalNote-settings"
			}
			p = fmt.Sprintf("%s (recovered %s).org", stem, want[:12])
			_, hash, err = e.read(id, p)
			if err != nil {
				return err
			}
			if hash == want {
				continue
			}
			if hash != "" {
				return workspace.ErrConflict
			}
		}
		if err := e.write(id, p, source, hash); err != nil {
			return err
		}
	}
	return nil
}
