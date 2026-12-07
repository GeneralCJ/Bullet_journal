import { LogicalPosition, LogicalSize } from "@tauri-apps/api/dpi";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import {
  currentMonitor,
  primaryMonitor,
  type Window,
} from "@tauri-apps/api/window";
import { getSetting, setSetting } from "../db/repositories/settingsRepo";
import {
  computeWidgetPlacement,
  normalizeDockPosition,
  parseSavedCustomPos,
  type CustomWidgetPos,
  type WidgetDockPosition,
} from "./widgetPlacement";

export const WIDGET_DOCK_KEY = "widget_dock";
export const WIDGET_CUSTOM_POS_KEY = "widget_custom_pos";
export const WIDGET_PIN_KEY = "widget_always_on_top";

export async function applyWidgetDockPosition(
  win: Window | WebviewWindow,
  dock: WidgetDockPosition,
  customPos?: CustomWidgetPos | null
): Promise<void> {
  try {
    const monitor = (await currentMonitor()) ?? (await primaryMonitor());
    if (!monitor) return;

    const placement = computeWidgetPlacement(
      dock,
      {
        x: monitor.workArea.position.x,
        y: monitor.workArea.position.y,
        width: monitor.workArea.size.width,
        height: monitor.workArea.size.height,
        scaleFactor: monitor.scaleFactor,
      },
      customPos
    );

    await win.setSize(new LogicalSize(placement.width, placement.height));
    await win.setPosition(new LogicalPosition(placement.x, placement.y));
  } catch (err) {
    console.error("Failed to position widget window:", err);
  }
}

export async function getWidgetVisibility(): Promise<boolean> {
  try {
    const widget = await WebviewWindow.getByLabel("widget");
    if (!widget) return false;
    return await widget.isVisible();
  } catch {
    return false;
  }
}

export async function togglePinnedWidgetFromMain(): Promise<boolean> {
  try {
    const widget = await WebviewWindow.getByLabel("widget");
    if (!widget) return false;

    const visible = await widget.isVisible();
    if (visible) {
      await widget.hide();
      return false;
    }

    const [dockRaw, customRaw] = await Promise.all([
      getSetting(WIDGET_DOCK_KEY),
      getSetting(WIDGET_CUSTOM_POS_KEY),
    ]);

    const dock = normalizeDockPosition(dockRaw);
    const customPos = parseSavedCustomPos(customRaw);

    await applyWidgetDockPosition(widget, dock, customPos);
    await widget.setAlwaysOnTop(true);
    await setSetting(WIDGET_PIN_KEY, "true");
    await widget.show();
    await widget.unminimize();
    await widget.setFocus();
    return true;
  } catch (err) {
    console.error("Failed to toggle pinned widget from main window:", err);
    return false;
  }
}
