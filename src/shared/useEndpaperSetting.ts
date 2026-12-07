import { useCallback, useEffect, useState } from "react";
import { useDbSubscription } from "../db/events";
import { getSetting, setSetting } from "../db/repositories/settingsRepo";

const ENDPAPER_MOTIF_KEY = "endpaper_motif";

export function useEndpaperSetting() {
  const [showMotif, setShowMotif] = useState<boolean>(true);

  const loadMotifSetting = useCallback(async () => {
    try {
      const saved = await getSetting(ENDPAPER_MOTIF_KEY);
      if (saved === "off") {
        setShowMotif(false);
      } else if (saved === "on" || saved === null) {
        setShowMotif(true);
      }
    } catch (error) {
      console.error("Failed to load endpaper_motif setting:", error);
    }
  }, []);

  useEffect(() => {
    void loadMotifSetting();
  }, [loadMotifSetting]);

  useDbSubscription(["settings"], () => {
    void loadMotifSetting();
  });

  const toggleMotif = useCallback(async () => {
    const nextValue = !showMotif;
    setShowMotif(nextValue);
    try {
      await setSetting(ENDPAPER_MOTIF_KEY, nextValue ? "on" : "off");
    } catch (error) {
      console.error("Failed to save endpaper_motif setting:", error);
    }
  }, [showMotif]);

  return { showMotif, toggleMotif };
}
