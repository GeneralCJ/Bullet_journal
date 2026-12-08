import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { getSetting, setSetting } from "../db/repositories/settingsRepo";

export const AUTOSTART_PROMPTED_KEY = "autostart_prompted";

export interface AutostartToggleResult {
  enabled: boolean;
  error: string | null;
}

function formatError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export async function getAutostartEnabled(): Promise<boolean> {
  try {
    return await isEnabled();
  } catch {
    return false;
  }
}

export async function shouldPromptForAutostart(): Promise<boolean> {
  try {
    const prompted = await getSetting(AUTOSTART_PROMPTED_KEY);
    if (prompted === "true") return false;

    const alreadyEnabled = await getAutostartEnabled();
    if (alreadyEnabled) {
      await setSetting(AUTOSTART_PROMPTED_KEY, "true");
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function respondToAutostartPrompt(
  enableOnStartup: boolean
): Promise<AutostartToggleResult> {
  try {
    await setSetting(AUTOSTART_PROMPTED_KEY, "true");
    if (!enableOnStartup) {
      return { enabled: await getAutostartEnabled(), error: null };
    }
    await enable();
    return { enabled: true, error: null };
  } catch (err) {
    return {
      enabled: await getAutostartEnabled(),
      error: formatError(err),
    };
  }
}

export async function toggleAutostart(
  next: boolean
): Promise<AutostartToggleResult> {
  try {
    if (next) {
      await enable();
    } else {
      await disable();
    }
    const confirmed = await isEnabled().catch(() => next);
    return { enabled: confirmed, error: null };
  } catch (err) {
    return {
      enabled: await getAutostartEnabled(),
      error: formatError(err),
    };
  }
}
