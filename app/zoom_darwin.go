//go:build darwin && !ios && !server

package main

/*
#cgo LDFLAGS: -framework Cocoa -framework WebKit
void orgWorkspaceZoom(void *window, int direction);
void orgCenterWindowControls(void *window, double height);
void orgWorkspaceInputDefaults(void);
*/
import "C"

import (
	"context"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func (h *Host) CenterWindowControls(ctx context.Context, height float64) {
	window, ok := ctx.Value(application.WindowKey).(application.Window)
	if !ok {
		return
	}
	application.InvokeSync(func() {
		C.orgCenterWindowControls(window.NativeWindow(), C.double(height))
	})
}

// Wails' default macOS zoom uses magnification, which pans a larger canvas.
// Keep the standard menu and shortcuts, but use WebKit's reflowing page zoom.
func configureZoom(a *application.App) {
	C.orgWorkspaceInputDefaults()
	menu := application.DefaultApplicationMenu()
	fileMenu := menu.FindByLabel("File").GetSubmenu()
	fileMenu.Clear()
	fileMenu.Add("Close Tab").OnClick(func(_ *application.Context) {
		a.Event.Emit("workspace:close-tab")
	})
	// WebView shortcuts use the same configurable registry as the palette.
	for _, role := range []application.Role{application.Undo, application.Redo} {
		if item := menu.FindByRole(role); item != nil {
			item.RemoveAccelerator()
		}
	}
	for label, direction := range map[string]int{"Actual Size": 0, "Zoom In": 1, "Zoom Out": -1} {
		menu.FindByLabel(label).RemoveAccelerator()
		menu.FindByLabel(label).OnClick(func(_ *application.Context) {
			application.InvokeSync(func() {
				if window := a.Window.Current(); window != nil {
					C.orgWorkspaceZoom(window.NativeWindow(), C.int(direction))
				}
			})
		})
	}
	a.Menu.Set(menu)
}

func zoomWindow(direction int) {
	if direction < -1 || direction > 1 {
		return
	}
	application.InvokeSync(func() {
		if window := application.Get().Window.Current(); window != nil {
			C.orgWorkspaceZoom(window.NativeWindow(), C.int(direction))
		}
	})
}
