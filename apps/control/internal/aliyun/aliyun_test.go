package aliyun_test

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strings"
	"testing"

	"renhanquan/control/internal/aliyun"
)

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

type stsCreds struct{ c aliyun.Cred }

func (s stsCreds) Fetch(context.Context) (aliyun.Cred, error) { return s.c, nil }

func TestCallUsesPostBodyAndValidSignature(t *testing.T) {
	creds := stsCreds{aliyun.Cred{
		AccessKeyID:     "STS.TESTKEY",
		AccessKeySecret: "test-secret-key",
		SecurityToken:   "secret-sts-token-value",
	}}
	secretPayload := `{"at":"tok-at","rt":"tok-rt","app_secret":"super-secret"}`

	var gotMethod, gotQuery, gotContentType string
	var gotForm url.Values
	hc := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		gotMethod = r.Method
		gotQuery = r.URL.RawQuery
		gotContentType = r.Header.Get("Content-Type")
		raw, _ := io.ReadAll(r.Body)
		gotForm, _ = url.ParseQuery(string(raw))
		return &http.Response{
			StatusCode: http.StatusOK,
			Body:       io.NopCloser(strings.NewReader(`{"Parameter":{"Name":"renhanquan/ewelink"}}`)),
			Header:     make(http.Header),
		}, nil
	})}

	if err := aliyun.UpdateSecretParameter(context.Background(), hc, "cn-beijing", creds, "renhanquan/ewelink", secretPayload); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if gotMethod != http.MethodPost {
		t.Fatalf("want POST, got %s", gotMethod)
	}
	if gotQuery != "" {
		t.Fatalf("expected empty query string, got %q", gotQuery)
	}
	if gotContentType != "application/x-www-form-urlencoded" {
		t.Fatalf("unexpected Content-Type: %q", gotContentType)
	}
	if gotForm.Get("Value") != secretPayload || gotForm.Get("SecurityToken") != "secret-sts-token-value" {
		t.Fatalf("expected params in form body, got %v", gotForm)
	}
	params := make(map[string]string, len(gotForm))
	for k, v := range gotForm {
		params[k] = v[0]
	}
	wantSig := aliyun.SignV1Method(http.MethodPost, "test-secret-key", params)
	if gotForm.Get("Signature") != wantSig {
		t.Fatalf("signature mismatch: got %q want %q", gotForm.Get("Signature"), wantSig)
	}
}

func TestCallSanitizesTransportAndHTTPErrors(t *testing.T) {
	creds := stsCreds{aliyun.Cred{
		AccessKeyID:     "STS.LEAKTEST",
		AccessKeySecret: "test-secret-key",
		SecurityToken:   "STS-TOKEN-MUST-NOT-LEAK",
	}}
	secretPayload := `{"at":"SECRET-AT","rt":"SECRET-RT"}`

	hcErr := &http.Client{Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
		return nil, errors.New("dial tcp: timeout")
	})}
	err := aliyun.UpdateSecretParameter(context.Background(), hcErr, "cn-beijing", creds, "renhanquan/ewelink", secretPayload)
	if err == nil {
		t.Fatal("expected transport error")
	}
	for _, secret := range []string{"STS-TOKEN-MUST-NOT-LEAK", "STS.LEAKTEST", "SECRET-AT", "SECRET-RT", "https://"} {
		if strings.Contains(err.Error(), secret) {
			t.Fatalf("transport error leaked %q: %v", secret, err)
		}
	}

	hcStatus := &http.Client{Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
		return &http.Response{
			StatusCode: http.StatusForbidden,
			Body:       io.NopCloser(strings.NewReader(`{"Code":"Forbidden","Message":"echoed SECRET-AT and STS-TOKEN-MUST-NOT-LEAK"}`)),
			Header:     make(http.Header),
		}, nil
	})}
	err = aliyun.UpdateSecretParameter(context.Background(), hcStatus, "cn-beijing", creds, "renhanquan/ewelink", secretPayload)
	if err == nil || !strings.Contains(err.Error(), "Forbidden") {
		t.Fatalf("expected status error with code, got %v", err)
	}
	for _, secret := range []string{"SECRET-AT", "STS-TOKEN-MUST-NOT-LEAK"} {
		if strings.Contains(err.Error(), secret) {
			t.Fatalf("HTTP error leaked %q: %v", secret, err)
		}
	}
}
