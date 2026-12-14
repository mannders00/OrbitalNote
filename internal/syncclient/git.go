package syncclient

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"regexp"
	"strings"
)

type Revision struct {
	Seq, Parent, Created int64
	Previous             int64
	Truncated            bool
	Author, File         string
	Path                 string
	Head                 int64
}

func (e *Engine) latest() int64 {
	var end int64
	for _, record := range e.state.Records {
		end = max(end, record.Remote)
	}
	return end
}

func (e *Engine) history(ctx context.Context, cursor int64) ([]Revision, error) {
	var page []Revision
	err := e.API.Request(ctx, "GET", fmt.Sprintf("/api/history/%d", cursor), nil, &page)
	return page, err
}

// A cleanup can leave arbitrarily large gaps between retained revisions.
func (e *Engine) Recent(ctx context.Context, before int64) ([]Revision, error) {
	end := e.latest()
	if before > 0 {
		end = min(end, before-1)
	}
	var page []Revision
	if err := e.API.Request(ctx, "GET", fmt.Sprintf("/api/recent/%d", end), nil, &page); err != nil {
		return nil, err
	}
	for i, r := range page {
		record, ok := e.state.Records[r.File]
		if !ok || r.Seq > end || r.Seq > record.Remote || r.Parent >= r.Seq || r.Parent < 0 ||
			r.Previous >= r.Seq || r.Previous < 0 || (i > 0 && r.Seq != page[i-1].Previous) {
			return nil, errors.New("invalid history entry")
		}
		page[i].Path, page[i].Head = record.Path, record.Remote
	}
	return page, nil
}

func (e *Engine) Version(ctx context.Context, file string, seq int64) (Document, error) {
	var data []byte
	if seq <= 0 || seq > e.state.Records[file].Remote {
		return Document{}, errors.New("invalid revision")
	}
	if err := e.API.Request(ctx, "GET", fmt.Sprintf("/api/revisions/%d", seq), nil, &data); err != nil {
		return Document{}, err
	}
	return e.Keys.Decrypt(file, data)
}

// Restore appends to the exact head the user reviewed. A concurrent commit
// fails the server's compare-and-swap instead of silently overwriting it.
func (e *Engine) Restore(ctx context.Context, r Revision) error {
	record := e.state.Records[r.File]
	if e.state.Pending != nil || r.Head != record.Remote || r.Seq >= record.Remote || e.Role == "viewer" {
		return errors.New("cannot restore; sync and review the current revision first")
	}
	s, err := e.snapshot()
	if err != nil {
		return err
	}
	if _, hash, err := e.read(s.ID, record.Path); err != nil || hash != record.Hash {
		return errors.New("sync local changes before restoring")
	}
	doc, err := e.Version(ctx, r.File, r.Seq)
	if err != nil {
		return err
	}
	data, err := e.Keys.Encrypt(doc)
	if err != nil {
		return err
	}
	var op [16]byte
	if _, err = rand.Read(op[:]); err != nil {
		return err
	}
	q := Commit{Vault: e.Keys.Vault, File: r.File, Parent: r.Head, Operation: hex.EncodeToString(op[:]), Data: data}
	if err = e.API.Request(ctx, "POST", "/api/commit", q, nil); err != nil {
		return err
	}
	return e.Tick(ctx)
}

// ExportGit emits a git fast-import stream on the unlocked client. In particular,
// never send the decrypted Git tree or author email addresses to the sync host.
func (e *Engine) ExportGit(ctx context.Context, out io.Writer) error {
	authors := regexp.MustCompile(`^(user-[0-9]+|unknown)$`)
	heads := map[string]int64{}
	var cursor int64
	end := e.latest()
	if end == 0 {
		return errors.New("no saved revisions to export")
	}
	if _, err := io.WriteString(out, "feature done\n"); err != nil {
		return err
	}
	for cursor < end {
		page, err := e.history(ctx, cursor)
		if err != nil {
			return err
		}
		if len(page) == 0 {
			return errors.New("incomplete revision history")
		}
		for _, rev := range page {
			if rev.Seq <= cursor || rev.Seq > end || rev.Previous != cursor || rev.Parent != heads[rev.File] ||
				!authors.MatchString(rev.Author) || rev.Created <= 0 {
				return errors.New("invalid history metadata")
			}
			doc, err := e.Version(ctx, rev.File, rev.Seq)
			if err != nil {
				return err
			}
			// Quote paths as Git C strings, never as fast-import commands.
			name := `"` + strings.ReplaceAll(doc.Path, `"`, `\"`) + `"`
			message := fmt.Sprintf("OrbitalNote revision %d", rev.Seq)
			if _, err = fmt.Fprintf(out, "commit refs/heads/orbitalnote\ncommitter %s <%s@users.orbitalnote.invalid> %d +0000\ndata %d\n%s\n",
				rev.Author, rev.Author, rev.Created, len(message), message); err != nil {
				return err
			}
			if doc.Deleted {
				_, err = fmt.Fprintf(out, "D %s\n\n", name)
			} else {
				_, err = fmt.Fprintf(out, "M 100644 inline %s\ndata %d\n%s\n\n", name, len(doc.Source), doc.Source)
			}
			if err != nil {
				return err
			}
			cursor, heads[rev.File] = rev.Seq, rev.Seq
			if cursor == end {
				break
			}
		}
	}
	for file, record := range e.state.Records {
		if heads[file] != record.Remote {
			return errors.New("history does not match the open workspace")
		}
	}
	_, err := io.WriteString(out, "done\n")
	return err
}
