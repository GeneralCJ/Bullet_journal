import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockInvoke,
  mockEmit,
  mockAvailableMonitors,
  mockCurrentMonitor,
  mockPrimaryMonitor,
  mockGetSetting,
  mockSetSetting,
  mockGetCurrentWindow,
  mockGetByLabel,
} = vi.hoisted(() => ({
  mockInvoke: vi.fn(),
  mockEmit: vi.fn(),
  mockAvailableMonitors: vi.fn(),
  mockCurrentMonitor: vi.fn(),
  mockPrimaryMonitor: vi.fn(),
  mockGetSetting: vi.fn(),
  mockSetSetting: vi.fn(),
  mockGetCurrentWindow: vi.fn(),
  mockGetByLabel: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: mockInvoke,
}));

vi.mock("@tauri-apps/api/event", () => ({
  emit: mockEmit,
}));

vi.mock("@tauri-apps/api/dpi", () => ({
  PhysicalPosition: class {
    constructor(
      public x: number,
      public y: number
    ) {}
  },
  PhysicalSize: class {
    constructor(
      public width: number,
      public height: number
    ) {}
  },
}));

vi.mock("@tauri-apps/api/window", () => ({
  availableMonitors: mockAvailableMonitors,
  currentMonitor: mockCurrentMonitor,
  primaryMonitor: mockPrimaryMonitor,
  getCurrentWindow: mockGetCurrentWindow,
}));

vi.mock("@tauri-apps/api/webviewWindow", () => ({
  WebviewWindow: {
    getByLabel: mockGetByLabel,
  },
}));

vi.mock("../db/repositories/settingsRepo", () => ({
  getSetting: mockGetSetting,
  setSetting: mockSetSetting,
}));

import {
  closeWidgetWindow,
  consumeAutostartWidgetLaunch,
  expandToMainFromWidget,
  hideMainIfVisible,
  togglePinnedWidgetFromMain,
} from "./widgetWindowActions";

function createMockWindow(visible = false) {
  return {
    isVisible: vi.fn().mockResolvedValue(visible),
    isMinimized: vi.fn().mockResolvedValue(false),
    unminimize: vi.fn().mockResolvedValue(undefined),
    outerPosition: vi.fn().mockResolvedValue({ x: 0, y: 0 }),
    setPosition: vi.fn().mockResolvedValue(undefined),
    setSize: vi.fn().mockResolvedValue(undefined),
    setAlwaysOnTop: vi.fn().mockResolvedValue(undefined),
    show: vi.fn().mockResolvedValue(undefined),
    hide: vi.fn().mockResolvedValue(undefined),
    setFocus: vi.fn().mockResolvedValue(undefined),
  };
}

describe("widgetWindowActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const monitor = {
      workArea: {
        position: { x: 0, y: 0 },
        size: { width: 1920, height: 1040 },
      },
      scaleFactor: 1,
    };
    mockAvailableMonitors.mockResolvedValue([monitor]);
    mockCurrentMonitor.mockResolvedValue(monitor);
    mockPrimaryMonitor.mockResolvedValue(monitor);
    mockGetSetting.mockResolvedValue(null);
    mockSetSetting.mockResolvedValue(undefined);
    mockEmit.mockResolvedValue(undefined);
  });

  it("hides main window when pinning widget from main", async () => {
    const widgetWin = createMockWindow(false);
    const mainWin = createMockWindow(true);
    mockGetByLabel.mockImplementation(async (label: string) =>
      label === "widget" ? widgetWin : label === "main" ? mainWin : null
    );

    const shown = await togglePinnedWidgetFromMain();

    expect(shown).toBe(true);
    expect(widgetWin.setAlwaysOnTop).toHaveBeenCalledWith(true);
    expect(widgetWin.show).toHaveBeenCalled();
    expect(widgetWin.setFocus).toHaveBeenCalled();
    expect(mainWin.hide).toHaveBeenCalled();
  });

  it("shows main window and hides widget on expandToMainFromWidget", async () => {
    const mainWin = createMockWindow(false);
    const currentWidget = createMockWindow(true);
    mockGetByLabel.mockImplementation(async (label: string) =>
      label === "main" ? mainWin : null
    );
    mockGetCurrentWindow.mockReturnValue(currentWidget);

    await expandToMainFromWidget();

    expect(mainWin.show).toHaveBeenCalled();
    expect(mainWin.unminimize).toHaveBeenCalled();
    expect(mainWin.setFocus).toHaveBeenCalled();
    expect(currentWidget.hide).toHaveBeenCalled();
    expect(
      currentWidget.hide.mock.invocationCallOrder[0]
    ).toBeLessThan(mainWin.setFocus.mock.invocationCallOrder[0]);
  });

  it("hides main window only when visible in hideMainIfVisible", async () => {
    const mainVisible = createMockWindow(true);
    mockGetByLabel.mockResolvedValueOnce(mainVisible);
    await hideMainIfVisible();
    expect(mainVisible.hide).toHaveBeenCalledTimes(1);

    const mainHidden = createMockWindow(false);
    mockGetByLabel.mockResolvedValueOnce(mainHidden);
    await hideMainIfVisible();
    expect(mainHidden.hide).not.toHaveBeenCalled();
  });

  it("invokes close_widget_or_quit on closeWidgetWindow", async () => {
    mockInvoke.mockResolvedValueOnce(undefined);
    await closeWidgetWindow();
    expect(mockInvoke).toHaveBeenCalledWith("close_widget_or_quit");
  });

  it("invokes consume_autostart_widget_launch cleanly", async () => {
    mockInvoke.mockResolvedValueOnce(true);
    const pending = await consumeAutostartWidgetLaunch();
    expect(pending).toBe(true);
    expect(mockInvoke).toHaveBeenCalledWith("consume_autostart_widget_launch");
  });
});
