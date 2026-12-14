package syncclient

import (
	"crypto/aes"
	"crypto/cipher"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"net/url"
	"strings"
)

// MemberAccess encodes only the derived v1 note and path keys, never the
// owner's recovery root. Treat it as a secret: it grants all retained content.
func (k *Keys) MemberAccess() string {
	data := append([]byte(nil), k.encryption...)
	data = append(data, k.names...)
	return "om1." + k.Vault + "." + base64.RawURLEncoding.EncodeToString(data)
}

func ParseMemberAccess(text string) (*Keys, error) {
	invalid := errors.New("invalid workspace invitation")
	parts := strings.Split(text, ".")
	if len(parts) != 3 || parts[0] != "om1" {
		return nil, invalid
	}
	id, err := hex.DecodeString(parts[1])
	if err != nil || len(id) != 16 || parts[1] != strings.ToLower(parts[1]) {
		return nil, invalid
	}
	data, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || len(data) != 64 {
		return nil, invalid
	}
	return contentKeys(parts[1], nil, data[:32:32], data[32:])
}

// OpenInvitation consumes the same URL fragment and authenticated envelope as
// the web editor. Never navigate to a pasted link or send its secret to the server.
func OpenInvitation(link, workspace, envelope string) (*Keys, error) {
	invalid := errors.New("paste the private invitation link for this workspace")
	u, err := url.Parse(link)
	if err != nil || u.Fragment == "" {
		return nil, invalid
	}
	fields, err := url.ParseQuery(u.Fragment)
	if err != nil || fields.Get("join") != workspace {
		return nil, invalid
	}
	key, err := base64.RawURLEncoding.DecodeString(fields.Get("key"))
	if err != nil || len(key) != 32 {
		return nil, invalid
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	aead, err := cipher.NewGCMWithRandomNonce(block)
	if err != nil {
		return nil, err
	}
	data, err := base64.RawURLEncoding.DecodeString(envelope)
	if err != nil {
		return nil, invalid
	}
	raw, err := aead.Open(nil, nil, data, []byte("orbitalnote/member/v1/"+workspace))
	if err != nil {
		return nil, invalid
	}
	return ParseMemberAccess(string(raw))
}
