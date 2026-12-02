package sms_test

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strings"
	"testing"

	"renhanquan/control/internal/aliyun"
	"renhanquan/control/internal/sms"
)

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

type stsCreds struct{ c aliyun.Cred }

func (s stsCreds) Fetch(context.Context) (aliyun.Cred, error) { return s.c, nil }

func TestAliyunSMSUsesPostAndSanitizesErrors(t *testing.T) {
	p := sms.NewAliyun("", "")
	p.SignName = "TestSign"
	p.TemplateCode = "100001"
	p.Creds = stsCreds{aliyun.Cred{
		AccessKeyID:     "STS.SMSKEY",
		AccessKeySecret: "sms-secret",
		SecurityToken:   "SMS-STS-SECRET-TOKEN",
	}}

	var gotMethod, gotQuery string
	var gotForm url.Values
	p.HTTP = &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		gotMethod = r.Method
		gotQuery = r.URL.RawQuery
		raw, _ := io.ReadAll(r.Body)
		gotForm, _ = url.ParseQuery(string(raw))
		return &http.Response{
			StatusCode: http.StatusOK,
			Body:       io.NopCloser(strings.NewReader(`{"Code":"OK","Model":{"VerifyResult":"PASS"}}`)),
			Header:     make(http.Header),
		}, nil
	})}

	ok, err := p.Check(context.Background(), "13800138000", "654321")
	if err != nil || !ok {
		t.Fatalf("expected PASS, got ok=%v err=%v", ok, err)
	}
	if gotMethod != http.MethodPost || gotQuery != "" {
		t.Fatalf("want POST with empty query, got method=%s query=%q", gotMethod, gotQuery)
	}
	if gotForm.Get("PhoneNumber") != "13800138000" || gotForm.Get("VerifyCode") != "654321" {
		t.Fatalf("missing form fields: %v", gotForm)
	}

	// Transport failure must never expose phone, OTP code, STS token or URL.
	p.HTTP = &http.Client{Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
		return nil, errors.New("connection reset")
	})}
	_, err = p.Check(context.Background(), "13800138000", "654321")
	if err == nil {
		t.Fatal("expected error")
	}
	for _, secret := range []string{"13800138000", "654321", "SMS-STS-SECRET-TOKEN", "STS.SMSKEY", "https://"} {
		if strings.Contains(err.Error(), secret) {
			t.Fatalf("SMS transport error leaked %q: %v", secret, err)
		}
	}

	// Upstream API error must keep Code while dropping Message that may echo PII.
	p.HTTP = &http.Client{Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
		return &http.Response{
			StatusCode: http.StatusOK,
			Body:       io.NopCloser(strings.NewReader(`{"Code":"isv.MOBILE_NUMBER_ILLEGAL","Message":"13800138000 invalid"}`)),
			Header:     make(http.Header),
		}, nil
	})}
	err = p.Send(context.Background(), "13800138000")
	if err == nil || !strings.Contains(err.Error(), "isv.MOBILE_NUMBER_ILLEGAL") {
		t.Fatalf("expected error code, got %v", err)
	}
	if strings.Contains(err.Error(), "13800138000") {
		t.Fatalf("SMS API error leaked phone number: %v", err)
	}
}
