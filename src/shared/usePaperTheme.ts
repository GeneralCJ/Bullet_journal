import { useCallback, useEffect, useState } from "react";
import { useDbSubscription } from "../db/events";
import { getSetting, setSetting } from "../db/repositories/settingsRepo";
import type { PaperTheme } from "../db/types";

const THEME_SETTING_KEY = "paper_theme";

export function usePaperTheme() {
  const [theme, setTheme] = useState<PaperTheme>("light");

  const applyTheme = useCallback((next: PaperTheme) => {
    setTheme(next);
    if (typeof document !== "undefined") {
      document.documentElement.dataset.theme = next;
    }
  }, []);

  const loadTheme = useCallback(async () => {
    try {
      const saved = await getSetting(THEME_SETTING_KEY);
      if (saved === "dark" || saved === "light") {
        applyTheme(saved);
      } else {
        applyTheme("light");
      }
    } catch (err) {
      console.error("Failed to load paper_theme setting:", err);
      applyTheme("light");
    }
  }, [applyTheme]);

  useEffect(() => {
    void loadTheme();
  }, [loadTheme]);

  useDbSubscription(["settings"], () => {
    void loadTheme();
  });

  const toggleTheme = useCallback(async () => {
    const next: PaperTheme = theme === "light" ? "dark" : "light";
    applyTheme(next);
    try {
      await setSetting(THEME_SETTING_KEY, next);
    } catch (err) {
      console.error("Failed to persist paper_theme setting:", err);
    }
  }, [applyTheme, theme]);

  return { theme, toggleTheme };
}
