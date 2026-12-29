import { invoke } from "@tauri-apps/api/core";
import { PhysicalPosition, PhysicalSize } from "@tauri-apps/api/dpi";
import { emit } from "@tauri-apps/api/event";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import {
  availableMonitors,
  currentMonitor,
  getCurrentWindow,
  primaryMonitor,
  type Monitor,
  type Window,
} from "@tauri-apps/api/window";
import { getSetting, setSetting } from "../db/repositories/settingsRepo";
import {
  computeCompactFocusPlacement,
  computeWidgetPlacement,
  normalizeDockPosition,
  parseSavedCustomPos,
  selectTargetMonitorRect,
  type CustomWidgetPos,
  type WidgetDockPosition,
  type WorkAreaRect,
} from "./widgetPlacement";

export const WIDGET_DOCK_KEY = "widget_dock";
export const WIDGET_CUSTOM_POS_KEY = "widget_custom_pos";
export const WIDGET_PIN_KEY = "widget_always_on_top";
export const WIDGET_SUPPRESS_MOVE_EVENT = "widget-suppress-move";

function toWorkAreaRect(monitor: Monitor): WorkAreaRect {
  return {
    x: monitor.workArea.position.x,
    y: monitor.workArea.position.y,
    width: monitor.workArea.size.width,
    height: monitor.workArea.size.height,
    scaleFactor: monitor.scaleFactor,
  };
}

async function resolveTargetWorkArea(
  win: Window | WebviewWindow,
  dock: WidgetDockPosition,
  customPos?: CustomWidgetPos | null
): Promise<WorkAreaRect | null> {
  const [monitors, curMon, priMon, widgetOuterPos] = await Promise.all([
    availableMonitors().catch(() => []),
    currentMonitor().catch(() => null),
    primaryMonitor().catch(() => null),
    dock === "custom" ? Promise.resolve(null) : win.outerPosition().catch(() => null),
  ]);

  const monitorRects = monitors.map(toWorkAreaRect);
  const fallbackMonitor = curMon ?? priMon ?? monitors[0] ?? null;
  if (!fallbackMonitor && monitorRects.length === 0) return null;

  return selectTargetMonitorRect(
    monitorRects,
    fallbackMonitor ? toWorkAreaRect(fallbackMonitor) : null,
    dock === "custom" ? customPos : widgetOuterPos
  );
}

export async function applyWidgetDockPosition(
  win: Window | WebviewWindow,
  dock: WidgetDockPosition,
  customPos?: CustomWidgetPos | null
): Promise<void> {
  try {
    const targetRect = await resolveTargetWorkArea(win, dock, customPos);
    if (!targetRect) return;
    const placement = computeWidgetPlacement(dock, targetRect, customPos);

    // Move first in physical screen space so Windows resolves the target monitor's DPI before sizing.
    await win.setPosition(new PhysicalPosition(placement.x, placement.y));
    await win.setSize(new PhysicalSize(placement.width, placement.height));
  } catch (err) {
    console.error("Failed to position widget window:", err);
  }
}

export async function applyWidgetCompactPlacement(
  win: Window | WebviewWindow,
  dock: WidgetDockPosition,
  customPos?: CustomWidgetPos | null
): Promise<void> {
  try {
    const targetRect = await resolveTargetWorkArea(win, dock, customPos);
    if (!targetRect) return;
    const placement = computeCompactFocusPlacement(dock, targetRect, customPos);
    await win.setPosition(new PhysicalPosition(placement.x, placement.y));
    await win.setSize(new PhysicalSize(placement.width, placement.height));
  } catch (err) {
    console.error("Failed to position compact widget window:", err);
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

    if (await widget.isMinimized()) {
      await widget.unminimize();
    }

    const [dockRaw, customRaw] = await Promise.all([
      getSetting(WIDGET_DOCK_KEY),
      getSetting(WIDGET_CUSTOM_POS_KEY),
    ]);

    const dock = normalizeDockPosition(dockRaw);
    const customPos = parseSavedCustomPos(customRaw);

    await emit(WIDGET_SUPPRESS_MOVE_EVENT, { dock });
    await new Promise((resolve) => setTimeout(resolve, 25));

    await applyWidgetDockPosition(widget, dock, customPos);
    await widget.setAlwaysOnTop(true);
    await setSetting(WIDGET_PIN_KEY, "true");
    await widget.show();
    await widget.setFocus();

    const mainWin = await WebviewWindow.getByLabel("main");
    if (mainWin) {
      await mainWin.hide();
    }
    return true;
  } catch (err) {
    console.error("Failed to toggle pinned widget from main window:", err);
    return false;
  }
}

export async function hideMainIfVisible(): Promise<void> {
  try {
    const mainWin = await WebviewWindow.getByLabel("main");
    if (mainWin && (await mainWin.isVisible())) {
      await mainWin.hide();
    }
  } catch (err) {
    console.error("Failed to hide main window:", err);
  }
}

export async function expandToMainFromWidget(): Promise<void> {
  try {
    const mainWindow = await WebviewWindow.getByLabel("main");
    if (mainWindow) {
      await mainWindow.show();
      await mainWindow.unminimize();
    }
    await getCurrentWindow().hide();
    if (mainWindow) {
      await mainWindow.setFocus();
    }
  } catch (err) {
    console.error("Failed to open main window:", err);
  }
}

export async function closeWidgetWindow(): Promise<void> {
  try {
    await invoke("close_widget_or_quit");
  } catch (err) {
    console.error("Failed to invoke close_widget_or_quit:", err);
    await getCurrentWindow()
      .hide()
      .catch(() => {});
  }
}

export async function consumeAutostartWidgetLaunch(): Promise<boolean> {
  try {
    return await invoke<boolean>("consume_autostart_widget_launch");
  } catch {
    return false;
  }
}
