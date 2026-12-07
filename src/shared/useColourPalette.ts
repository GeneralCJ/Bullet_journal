import { useCallback, useEffect, useRef, useState } from "react";
import { useDbSubscription } from "../db/events";
import { getSetting, setSetting } from "../db/repositories/settingsRepo";
import { normalizePaletteId, type WadaPaletteId } from "./wadaPalettes";

const COLOUR_PALETTE_KEY = "colour_palette";

export function applyPaletteToRoot(
  root: { dataset: Record<string, string | undefined> },
  next: WadaPaletteId
): void {
  if (next === "default") {
    delete root.dataset.palette;
  } else {
    root.dataset.palette = next;
  }
}

export function createRequestSeqGuard() {
  let seq = 0;
  return {
    next() {
      seq += 1;
      return seq;
    },
    isCurrent(token: number) {
      return token === seq;
    },
  };
}

export function useColourPalette() {
  const [paletteId, setPaletteId] = useState<WadaPaletteId>("default");
  const requestGuardRef = useRef(createRequestSeqGuard());

  const applyPalette = useCallback((next: WadaPaletteId) => {
    setPaletteId(next);
    if (typeof document !== "undefined") {
      applyPaletteToRoot(document.documentElement, next);
    }
  }, []);

  const loadPalette = useCallback(async () => {
    const token = requestGuardRef.current.next();
    try {
      const saved = await getSetting(COLOUR_PALETTE_KEY);
      if (!requestGuardRef.current.isCurrent(token)) return;
      applyPalette(normalizePaletteId(saved));
    } catch (error) {
      if (!requestGuardRef.current.isCurrent(token)) return;
      console.error("Failed to load colour_palette setting:", error);
      applyPalette("default");
    }
  }, [applyPalette]);

  useEffect(() => {
    void loadPalette();
  }, [loadPalette]);

  useDbSubscription(["settings"], () => {
    void loadPalette();
  });

  const selectPalette = useCallback(
    async (next: WadaPaletteId) => {
      requestGuardRef.current.next();
      const normalized = normalizePaletteId(next);
      applyPalette(normalized);
      try {
        await setSetting(COLOUR_PALETTE_KEY, normalized);
      } catch (error) {
        console.error("Failed to persist colour_palette setting:", error);
      }
    },
    [applyPalette]
  );

  return { paletteId, selectPalette };
}
