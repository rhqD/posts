package audit_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"renhanquan/control/internal/audit"
	"renhanquan/control/internal/store"
	"renhanquan/control/internal/store/filestore"
)

func newLogger(t *testing.T) (*audit.Logger, string) {
	t.Helper()
	dir := t.TempDir()
	st, err := filestore.Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	l, err := audit.New(st)
	if err != nil {
		t.Fatal(err)
	}
	return l, filepath.Join(dir, "audit.jsonl")
}

func TestChainVerifies(t *testing.T) {
	l, path := newLogger(t)
	for i := 0; i < 5; i++ {
		if err := l.RecordSync(context.Background(), store.Entry{
			Kind: audit.KindLogin, Result: audit.ResultOK,
			Actor: store.Anonymous(),
		}); err != nil {
			t.Fatal(err)
		}
	}
	l.Close()

	res, err := audit.Verify(path)
	if err != nil {
		t.Fatal(err)
	}
	if !res.OK || res.Entries != 5 {
		t.Fatalf("want 5 valid entries, got %+v", res)
	}
}

func TestChainDetectsEdit(t *testing.T) {
	l, path := newLogger(t)
	for i := 0; i < 3; i++ {
		_ = l.RecordSync(context.Background(), store.Entry{
			Kind: audit.KindLogin, Result: audit.ResultOK,
			Actor: store.Anonymous(),
		})
	}
	l.Close()

	body, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	edited := strings.Replace(string(body), `"result":"ok"`, `"result":"denied"`, 1)
	if edited == string(body) {
		t.Skip("nothing to edit")
	}
	if err := os.WriteFile(path, []byte(edited), 0o600); err != nil {
		t.Fatal(err)
	}

	res, err := audit.Verify(path)
	if err != nil {
		t.Fatal(err)
	}
	if res.OK {
		t.Fatal("expected the chain to break after an edit")
	}
}

func TestChainVerifiesNestedStructsInDetail(t *testing.T) {
	l, path := newLogger(t)
	now := time.Now().UTC()
	subject := store.Subject{Kind: store.KindUser, ID: "u1", Phone: "138****5678"}
	policies := []store.Policy{{
		ID: "p1", SubjectKind: store.KindUser, SubjectID: "u1",
		Resource: "device:ac202", Action: "control", Effect: "allow",
		GrantedBy: "root", GrantedAt: now,
	}}
	if err := l.RecordSync(context.Background(), store.Entry{
		Kind: "policy.device.set", Result: "pending", Actor: subject,
		Detail: map[string]any{"subject": subject, "device": "ac202", "access": "control", "policies": policies},
	}); err != nil {
		t.Fatal(err)
	}
	if err := l.RecordSync(context.Background(), store.Entry{
		Kind: audit.KindPolicyGrant, Result: audit.ResultOK, Actor: subject,
		Detail: map[string]any{"policy": policies[0]},
	}); err != nil {
		t.Fatal(err)
	}
	l.Close()

	res, err := audit.Verify(path)
	if err != nil {
		t.Fatal(err)
	}
	if !res.OK || res.Entries != 2 {
		t.Fatalf("want 2 valid entries with nested structs, got %+v", res)
	}
}

func TestChainVerifiesLegacyStructOrderAndDetectsInjectedField(t *testing.T) {
	path := filepath.Join(t.TempDir(), "audit.jsonl")
	// Simulate an entry written by the pre-fix logger where Detail["subject"]
	// was serialized in struct field order ("kind" before "id").
	e := store.Entry{
		ID:     "legacy-1",
		At:     time.Date(2026, 11, 15, 10, 0, 0, 0, time.UTC),
		Kind:   "policy.device.set",
		Actor:  store.Subject{Kind: store.KindUser, ID: "root"},
		Result: "pending",
		Detail: map[string]any{"subject": store.Subject{Kind: store.KindUser, ID: "u1", Phone: "138****5678"}},
	}
	payload, err := json.Marshal(e)
	if err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256(payload)
	e.Hash = hex.EncodeToString(sum[:])
	line, err := json.Marshal(e)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, append(line, '\n'), 0o600); err != nil {
		t.Fatal(err)
	}

	res, err := audit.Verify(path)
	if err != nil {
		t.Fatal(err)
	}
	if !res.OK || res.Entries != 1 {
		t.Fatalf("legacy untouched entry should verify, got %+v", res)
	}

	// Injecting an unknown JSON field (which json.Unmarshal alone ignores) must break the chain.
	tampered := strings.Replace(string(line), `"result":"pending"`, `"result":"pending","extra":"tampered"`, 1)
	if err := os.WriteFile(path, []byte(tampered+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	res, err = audit.Verify(path)
	if err != nil {
		t.Fatal(err)
	}
	if res.OK {
		t.Fatal("expected injected unknown field to break verification")
	}
}
