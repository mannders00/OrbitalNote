package syncclient

import (
	"context"
	"encoding/hex"
	"errors"
	"path"
	"sort"
	"strings"

	"github.com/mannders00/OrbitalNote/internal/workspace"
)

const FolderEndpoint = "/api/folder/v1"

type FolderRequest struct {
	Method, Folder, Path, Revision string
	Data                           []byte
}
type FolderManifest struct {
	Folder string
	Role   string `json:",omitempty"`
	Files  map[string]string
}
type FolderContent struct {
	Data []byte
}

func (a *API) folderRequest(ctx context.Context, q FolderRequest, out any) error {
	return a.request(ctx, "POST", FolderEndpoint, q, out, 2*workspace.MaxFileSize)
}
func (a *API) FolderManifest(ctx context.Context, folder string) (FolderManifest, error) {
	var m FolderManifest
	err := a.folderRequest(ctx, FolderRequest{Method: "manifest", Folder: folder}, &m)
	if err == nil && (m.Folder == "" || folder != "" && m.Folder != folder || m.Files == nil) {
		err = errors.New("unexpected folder manifest")
	}
	for p, hash := range m.Files {
		if _, decodeErr := hex.DecodeString(hash); !validPath(p) || len(hash) != 64 || decodeErr != nil {
			return m, errors.New("invalid note in folder manifest")
		}
	}
	return m, err
}

func (e *Engine) tickFolder(ctx context.Context) error {
	s := e.Workspace.Status()
	if s.Key != e.WorkspaceKey {
		return errors.New("local folder changed")
	}
	local, err := e.Workspace.NoteRevisions(s.ID)
	if err != nil {
		return err
	}
	remote, err := e.API.FolderManifest(ctx, e.folder)
	if err != nil {
		return err
	}
	e.Role = remote.Role
	paths := map[string]bool{}
	for p := range local {
		paths[p] = true
	}
	for p := range remote.Files {
		paths[p] = true
	}
	for p := range e.state.Records {
		paths[p] = true
	}
	ordered := make([]string, 0, len(paths))
	for p := range paths {
		if !validPath(p) {
			return errors.New("unsupported folder sync path: " + p)
		}
		ordered = append(ordered, p)
	}
	sort.Strings(ordered)
	for _, p := range ordered {
		base := e.state.Records[p].Hash
		l, r := local[p], remote.Files[p]
		if l == r && l == base {
			continue
		}
		// Keep a viewer's independent local edits private, including deletions.
		if e.Role == "viewer" && l != base && l != r {
			continue
		}
		next, err := e.reconcileFolderFile(ctx, s.ID, p, base, l, r)
		if err != nil {
			return err
		}
		old := e.state.Records[p]
		if next == "" {
			delete(e.state.Records, p)
		} else {
			e.state.Records[p] = Record{Path: p, Hash: next}
		}
		if err := e.save(); err != nil {
			if base == "" {
				delete(e.state.Records, p)
			} else {
				e.state.Records[p] = old
			}
			return err
		}
	}
	return nil
}

func (e *Engine) reconcileFolderFile(ctx context.Context, id uint64, p, base, local, remote string) (string, error) {
	if local == remote {
		return local, nil
	}
	q := FolderRequest{Folder: e.folder, Path: p, Revision: remote}
	if local != base && local != "" {
		data, hash, err := e.read(id, p)
		if err != nil {
			return "", err
		}
		if hash != local {
			return "", workspace.ErrConflict
		}
		q.Method, q.Data = "save", data
		if remote == base {
			return local, e.API.folderRequest(ctx, q, nil)
		}
		// Preserve the offline edit on the host before replacing or deleting
		// the local original. A content-derived name makes retries idempotent.
		stem := strings.TrimSuffix(p, path.Ext(p))
		if p == workspace.SettingsFile {
			stem = "OrbitalNote-settings"
		}
		copy := FolderRequest{Method: "save", Folder: e.folder, Path: stem + " (sync conflict " + local[:12] + ").org", Data: data}
		if err := e.API.folderRequest(ctx, copy, nil); err != nil {
			return "", err
		}
	}
	if local == "" && remote == base {
		q.Method = "remove"
		return "", e.API.folderRequest(ctx, q, nil)
	}
	// A concurrent local deletion loses to a remote edit. A remote deletion
	// wins at the original path after any local edit was preserved above.
	if remote == "" {
		return "", e.Workspace.Remove(id, p, local)
	}
	q.Method, q.Data = "read", nil
	var content FolderContent
	if err := e.API.folderRequest(ctx, q, &content); err != nil {
		return "", err
	}
	if workspace.Revision(content.Data) != remote {
		return "", workspace.ErrConflict
	}
	return remote, e.write(id, p, content.Data, local)
}
