import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockEnable, mockDisable, mockIsEnabled, mockGetSetting, mockSetSetting } =
  vi.hoisted(() => ({
    mockEnable: vi.fn(),
    mockDisable: vi.fn(),
    mockIsEnabled: vi.fn(),
    mockGetSetting: vi.fn(),
    mockSetSetting: vi.fn(),
  }));

vi.mock("@tauri-apps/plugin-autostart", () => ({
  enable: mockEnable,
  disable: mockDisable,
  isEnabled: mockIsEnabled,
}));

vi.mock("../db/repositories/settingsRepo", () => ({
  getSetting: mockGetSetting,
  setSetting: mockSetSetting,
}));

import {
  AUTOSTART_PROMPTED_KEY,
  getAutostartEnabled,
  respondToAutostartPrompt,
  shouldPromptForAutostart,
  toggleAutostart,
} from "./autostartActions";

describe("autostartActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSetting.mockResolvedValue(null);
    mockSetSetting.mockResolvedValue(undefined);
    mockEnable.mockResolvedValue(undefined);
    mockDisable.mockResolvedValue(undefined);
    mockIsEnabled.mockResolvedValue(false);
  });

  it("prompts on first launch when not yet prompted and autostart disabled", async () => {
    expect(await shouldPromptForAutostart()).toBe(true);
  });

  it("does not prompt again after autostart_prompted is persisted", async () => {
    mockGetSetting.mockResolvedValueOnce("true");
    expect(await shouldPromptForAutostart()).toBe(false);
    expect(mockIsEnabled).not.toHaveBeenCalled();
  });

  it("skips prompt and records prompted if autostart is already enabled", async () => {
    mockIsEnabled.mockResolvedValueOnce(true);
    expect(await shouldPromptForAutostart()).toBe(false);
    expect(mockSetSetting).toHaveBeenCalledWith(AUTOSTART_PROMPTED_KEY, "true");
  });

  it("enables autostart and saves prompted flag when user accepts", async () => {
    const res = await respondToAutostartPrompt(true);
    expect(mockEnable).toHaveBeenCalledTimes(1);
    expect(mockSetSetting).toHaveBeenCalledWith(AUTOSTART_PROMPTED_KEY, "true");
    expect(res).toEqual({ enabled: true, error: null });
  });

  it("saves prompted flag without enabling when user declines", async () => {
    const res = await respondToAutostartPrompt(false);
    expect(mockEnable).not.toHaveBeenCalled();
    expect(mockSetSetting).toHaveBeenCalledWith(AUTOSTART_PROMPTED_KEY, "true");
    expect(res).toEqual({ enabled: false, error: null });
  });

  it("returns structured error instead of throwing when OS blocks autostart enable", async () => {
    mockEnable.mockRejectedValueOnce(new Error("Registry access denied"));
    const res = await respondToAutostartPrompt(true);
    expect(mockSetSetting).toHaveBeenCalledWith(AUTOSTART_PROMPTED_KEY, "true");
    expect(res.enabled).toBe(false);
    expect(res.error).toContain("Registry access denied");
  });

  it("toggles autostart on and off cleanly", async () => {
    mockIsEnabled.mockResolvedValueOnce(true);
    const onRes = await toggleAutostart(true);
    expect(mockEnable).toHaveBeenCalledTimes(1);
    expect(onRes).toEqual({ enabled: true, error: null });

    mockIsEnabled.mockResolvedValueOnce(false);
    const offRes = await toggleAutostart(false);
    expect(mockDisable).toHaveBeenCalledTimes(1);
    expect(offRes).toEqual({ enabled: false, error: null });
  });

  it("returns false safely in getAutostartEnabled when plugin fails", async () => {
    mockIsEnabled.mockRejectedValueOnce(new Error("Not running in Tauri"));
    expect(await getAutostartEnabled()).toBe(false);
  });
});
