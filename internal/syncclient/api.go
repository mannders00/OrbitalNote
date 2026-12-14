package syncclient

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const WorkspacesURL = "https://sync.orbitalnote.org/workspaces"

type API struct {
	URL, Token string
	HTTP       *http.Client
}
type APIError struct {
	Status  int
	Message string
}

func (e *APIError) Error() string { return e.Message }
func NewAPI(origin, token string) (*API, error) {
	return newAPI(origin, token, false)
}

// Only explicit trusted-folder connections may use HTTP on a private VPN IP.
func NewFolderAPI(origin, token string) (*API, error) {
	return newAPI(origin, token, true)
}
func newAPI(origin, token string, folder bool) (*API, error) {
	origin = strings.TrimRight(strings.TrimSpace(origin), "/")
	u, err := url.Parse(origin)
	// The hosted dashboard and the original preview share an origin. Keep
	// the namespace in the saved endpoint and checkpoint binding.
	if err != nil || u.Host == "" || (u.EscapedPath() != "" && (folder || u.EscapedPath() != "/workspaces")) || u.RawQuery != "" || u.ForceQuery || u.Fragment != "" || u.User != nil || (u.Scheme != "https" && !(u.Scheme == "http" && (u.Hostname() == "127.0.0.1" || u.Hostname() == "localhost" || folder && net.ParseIP(u.Hostname()).IsPrivate()))) {
		return nil, errors.New("use an HTTPS server origin, or HTTP localhost for development")
	}
	client := &http.Client{Timeout: 30 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return errors.New("sync server redirects are not allowed") }}
	if folder && u.Scheme == "http" && net.ParseIP(u.Hostname()).IsPrivate() {
		// Route the owner credential directly through the configured tunnel,
		// not through an HTTP proxy inherited from the desktop environment.
		transport := http.DefaultTransport.(*http.Transport).Clone()
		transport.Proxy = nil
		client.Transport = transport
	}
	return &API{URL: origin, Token: token, HTTP: client}, nil
}
func (a *API) Request(ctx context.Context, method, path string, input, output any) error {
	return a.request(ctx, method, path, input, output, MaxCipher)
}

type DeviceLogin struct {
	Code string `json:"code"`
	URL  string `json:"url"`
}

type DeviceApproval struct {
	Approved               bool
	WorkspaceID            string `json:"workspace_id"`
	Workspace, Envelope    string
	Initialized, Confirmed bool
}

// Keep the device bearer on the API, never in the UI or terminal response.
func (a *API) StartDevice(ctx context.Context, label string) (DeviceLogin, error) {
	var login struct {
		DeviceLogin
		Token string
	}
	if err := a.Request(ctx, "POST", "/api/device/start", map[string]string{"label": label}, &login); err != nil {
		return DeviceLogin{}, err
	}
	if login.Token == "" || login.Code == "" || login.URL == "" {
		return DeviceLogin{}, errors.New("invalid device login response")
	}
	a.Token = login.Token
	return login.DeviceLogin, nil
}

func (a *API) PollDevice(ctx context.Context) (DeviceApproval, error) {
	var result DeviceApproval
	err := a.Request(ctx, "POST", "/api/device/poll", map[string]string{"token": a.Token}, &result)
	return result, err
}

func (a *API) request(ctx context.Context, method, path string, input, output any, limit int64) error {
	var body io.Reader
	if input != nil {
		b, err := json.Marshal(input)
		if err != nil {
			return err
		}
		body = bytes.NewReader(b)
	}
	r, err := http.NewRequestWithContext(ctx, method, a.URL+path, body)
	if err != nil {
		return err
	}
	if a.Token != "" {
		r.Header.Set("Authorization", "Bearer "+a.Token)
	}
	if input != nil {
		r.Header.Set("Content-Type", "application/json")
	}
	resp, err := a.HTTP.Do(r)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil {
		return err
	}
	if int64(len(data)) > limit {
		return errors.New("server response too large")
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		var e struct {
			Error string `json:"error"`
		}
		_ = json.Unmarshal(data, &e)
		if e.Error == "" {
			e.Error = fmt.Sprintf("Sync server returned HTTP %d", resp.StatusCode)
		}
		return &APIError{resp.StatusCode, e.Error}
	}
	if raw, ok := output.(*[]byte); ok {
		*raw = data
		return nil
	}
	if output == nil {
		return nil
	}
	return json.Unmarshal(data, output)
}

type Vault struct {
	ID    string `json:"id"`
	Check []byte `json:"check"`
}
type Head struct {
	File string `json:"file"`
	Seq  int64  `json:"seq"`
	Size int64  `json:"size"`
}
type Manifest struct {
	Role  string `json:"role,omitempty"`
	Vault string `json:"vault"`
	Heads []Head `json:"heads"`
	Used  int64  `json:"used"`
	Quota int64  `json:"quota"`
}
type Commit struct {
	Vault     string `json:"vault"`
	File      string `json:"file"`
	Operation string `json:"operation"`
	Parent    int64  `json:"parent"`
	Data      []byte `json:"data"`
}
