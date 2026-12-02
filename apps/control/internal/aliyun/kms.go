package aliyun

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// Cred is one set of credentials. Token is empty for a static key and set for
// STS / instance-role credentials.
type Cred struct {
	AccessKeyID     string
	AccessKeySecret string
	SecurityToken   string
	Expires         time.Time
}

type Credentials interface {
	Fetch(ctx context.Context) (Cred, error)
}

// StaticCreds is a long-lived RAM key. Development only.
type StaticCreds struct {
	AccessKeyID     string
	AccessKeySecret string
}

func (s StaticCreds) Fetch(context.Context) (Cred, error) {
	return Cred{AccessKeyID: s.AccessKeyID, AccessKeySecret: s.AccessKeySecret}, nil
}

func defaultHTTPClient(timeout time.Duration) *http.Client {
	return &http.Client{
		Timeout: timeout,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
}

// NewNonce returns a random RPC SignatureNonce, falling back to a timestamp
// only if crypto/rand fails.
func NewNonce() string {
	var b [16]byte
	if _, err := rand.Read(b[:]); err == nil {
		return hex.EncodeToString(b[:])
	}
	return fmt.Sprintf("%d", time.Now().UnixNano())
}

// Call performs one signed RPC POST request (form-encoded body so secrets and
// STS tokens never appear in URLs or *url.Error transport messages) and returns
// the raw response body.
func Call(ctx context.Context, hc *http.Client, endpoint, action, version string, creds Credentials, params map[string]string) ([]byte, error) {
	if hc == nil {
		hc = defaultHTTPClient(10 * time.Second)
	}
	cred, err := creds.Fetch(ctx)
	if err != nil {
		return nil, err
	}

	p := map[string]string{
		"Format":           "JSON",
		"Version":          version,
		"AccessKeyId":      cred.AccessKeyID,
		"SignatureMethod":  "HMAC-SHA1",
		"SignatureVersion": "1.0",
		"SignatureNonce":   NewNonce(),
		"Timestamp":        time.Now().UTC().Format("2006-01-02T15:04:05Z"),
		"Action":           action,
	}
	if cred.SecurityToken != "" {
		p["SecurityToken"] = cred.SecurityToken
	}
	for k, v := range params {
		p[k] = v
	}
	p["Signature"] = SignV1Method(http.MethodPost, cred.AccessKeySecret, p)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(CanonicalQuery(p)))
	if err != nil {
		return nil, fmt.Errorf("aliyun %s: invalid endpoint", action)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := hc.Do(req)
	if err != nil {
		return nil, fmt.Errorf("aliyun %s: transport failed", action)
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("aliyun %s: response read failed", action)
	}
	if resp.StatusCode != http.StatusOK {
		var head struct {
			Code string `json:"Code"`
		}
		if json.Unmarshal(body, &head) == nil && head.Code != "" {
			return nil, fmt.Errorf("aliyun %s: http %d (%s)", action, resp.StatusCode, head.Code)
		}
		return nil, fmt.Errorf("aliyun %s: http %d", action, resp.StatusCode)
	}
	return body, nil
}

// GetSecret reads one secret version from KMS Secrets Manager.
func GetSecret(ctx context.Context, hc *http.Client, region string, creds Credentials, name string) (string, error) {
	endpoint := "https://kms." + region + ".aliyuncs.com/"
	body, err := Call(ctx, hc, endpoint, "GetSecretValue", "2016-01-20", creds, map[string]string{
		"SecretName":   name,
		"VersionStage": "ACSCURRENT",
	})
	if err != nil {
		return "", err
	}
	var out struct {
		SecretData string `json:"SecretData"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return "", fmt.Errorf("kms: decode: %w", err)
	}
	if out.SecretData == "" {
		return "", fmt.Errorf("kms: secret %q is empty", name)
	}
	return out.SecretData, nil
}
