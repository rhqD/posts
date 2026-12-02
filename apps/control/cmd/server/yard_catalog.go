package main

import (
	"context"
	"errors"
	"fmt"
	"path"
	"strings"

	"renhanquan/control/internal/audit"
	"renhanquan/control/internal/store"
)

// Scene keys match the yard viewer. Provider keys are kept for the two existing
// bindings so their permissions, actions and history stay with the same device.
var yardPanel = []struct {
	scene, key, provider, kind, name, position string
}{
	{"floodlight", "1001e500e6", "sonoff", "light", "西墙投光灯", "前院/西墙"},
	{"gate", "yard-gate", "", "light", "院门双球灯", "前院/院门/两侧门柱顶"},
	{"entry", "yard-entry", "", "light", "一楼门口吸顶灯", "前院/一楼正门/檐下"},
	{"rearDoor", "yard-rearDoor", "", "light", "一楼后门吸顶灯", "后院/一楼后门/檐下"},
	{"balcony", "yard-balcony", "", "light", "二楼阳台吸顶灯", "201阳台/顶棚"},
	{"ac202", "xiaomi-959023669", "xiaomi", "climate", "202 卧室空调", "202房间/西墙靠北"},
	{"terrace", "yard-terrace", "", "light", "三楼露台门灯", "三楼北露台/露台门上方"},
	{"atticDesk", "yard-atticDesk", "", "light", "阁楼台灯", "三楼阁楼/手工工作台/台面"},
	{"atticFloor", "yard-atticFloor", "", "light", "阁楼落地灯", "三楼阁楼/书桌旁"},
}

func seedYardPanel(ctx context.Context, st store.Store, al *audit.Logger, address string) error {
	if address == "" {
		return nil
	}
	root := strings.TrimSuffix(address, "/")
	if !path.IsAbs(root) || path.Clean(root) != root || root == "/" {
		return errors.New("YARD_HOME_ADDRESS must be an absolute location path")
	}

	operation := string(store.NewID())
	entry := store.Entry{Kind: "device.catalog.register", Actor: store.Subject{Kind: store.KindSystem},
		Detail: map[string]any{"operation": operation}}
	changed := []string{}
	err := st.Tx(ctx, func(tx store.Store) error {
		for _, item := range yardPanel {
			d, err := tx.Devices().Get(ctx, item.key)
			switch {
			case errors.Is(err, store.ErrNotFound):
				d = &store.Device{Key: item.key, Name: item.name, Provider: item.provider, Kind: item.kind,
					Missing: item.provider != "", IntegrationStatus: store.Integrated}
				if item.provider == "" {
					d.IntegrationStatus = store.NotIntegrated
				}
			case err != nil:
				return err
			case (d.SceneKey == "" && d.Provider != item.provider) || (d.SceneKey != "" && d.SceneKey != item.scene):
				return fmt.Errorf("device %s already has a different binding", item.key)
			case d.SceneKey == item.scene && d.Location != "":
				continue
			}
			if d.Room == "" && d.SceneKey == "" {
				d.Room, _, _ = strings.Cut(item.position, "/")
			}
			d.SceneKey = item.scene
			if d.Location == "" {
				d.Location = root + "/" + item.position + "/"
			}
			if err := tx.Devices().Upsert(ctx, d); err != nil {
				return err
			}
			changed = append(changed, d.Key)
		}
		if len(changed) == 0 {
			return nil
		}
		entry.Result = "pending"
		entry.Detail["devices"] = changed
		return al.RecordSync(ctx, entry)
	})
	if err != nil || len(changed) == 0 {
		return err
	}
	entry.Result = audit.ResultOK
	return al.RecordSync(ctx, entry)
}
