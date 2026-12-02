package main

import (
	"context"
	"testing"

	"renhanquan/control/internal/audit"
	"renhanquan/control/internal/device"
	"renhanquan/control/internal/store"
	"renhanquan/control/internal/store/filestore"
)

type panelDiscovery struct{ device.Provider }

func (panelDiscovery) Discover(context.Context) ([]device.Descriptor, error) {
	return []device.Descriptor{
		{Key: "1001e500e6", Provider: "sonoff", Name: "vendor name", Online: true},
		{Key: "xiaomi-959023669", Provider: "xiaomi", Kind: "climate"},
		{Key: "other-house", Provider: "sonoff"},
	}, nil
}

func TestPanelRegistrationSurvivesDiscoveryAndRestart(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	st, err := filestore.Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	al, err := audit.New(st)
	if err != nil {
		t.Fatal(err)
	}
	defer al.Close()
	discover := func() {
		if err := device.Sync(ctx, st, panelDiscovery{}); err != nil {
			t.Fatal(err)
		}
	}
	discover()
	for _, address := range []string{"/测试住宅/", "/新的默认地址/"} {
		if err := seedYardPanel(ctx, st, al, address); err != nil {
			t.Fatal(err)
		}
		discover()
	}
	st, err = filestore.Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	all, err := st.Devices().List(ctx)
	if err != nil || len(all) != 10 {
		t.Fatalf("inventory count %d, err %v", len(all), err)
	}
	for _, item := range yardPanel {
		d, err := st.Devices().Get(ctx, item.key)
		if err != nil {
			t.Fatal(err)
		}
		if d.Location != "/测试住宅/"+item.position+"/" || d.SceneKey != item.scene || d.Missing {
			t.Fatalf("incorrect registration for %s", item.key)
		}
		if item.provider == "" {
			if d.IntegrationStatus != store.NotIntegrated || d.Online || len(d.Actions) != 0 {
				t.Fatalf("unintegrated device acquired vendor state: %s", item.key)
			}
		} else if d.IntegrationStatus != store.Integrated {
			t.Fatalf("lost integration: %s", item.key)
		}
	}
	other, _ := st.Devices().Get(ctx, "other-house")
	lamp, _ := st.Devices().Get(ctx, "1001e500e6")
	if other.SceneKey != "" || other.Location != "" || lamp.Name != "vendor name" {
		t.Fatal("overwrote existing metadata")
	}
	entries, err := st.Audit().Query(ctx, store.Query{Kind: "device.catalog.register"}, 10)
	if err != nil || len(entries) != 2 {
		t.Fatalf("registration should be audited once: %d entries, %v", len(entries), err)
	}
}
