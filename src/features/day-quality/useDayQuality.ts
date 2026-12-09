import { useCallback, useEffect, useState } from "react";
import { useDbSubscription } from "../../db/events";
import {
  getDailyCompletionStatsInRange,
  type DailyCompletionStat,
} from "../../db/repositories/dayLogsRepo";
import { getHeatmapWindow, type HeatmapRange } from "../../shared/calendarUtils";

export function useDayQuality(anchorMonthKey: string) {
  const [range, setRange] = useState<HeatmapRange>("6M");
  const [stats, setStats] = useState<DailyCompletionStat[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDayQuality = useCallback(
    async (monthKey: string, nextRange: HeatmapRange) => {
      try {
        const win = getHeatmapWindow(monthKey, nextRange);
        const rows = await getDailyCompletionStatsInRange(
          win.startDate,
          win.endDate
        );
        setStats(rows);
      } catch (err) {
        console.error("Failed to load Day Quality stats:", err);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    setLoading(true);
    void loadDayQuality(anchorMonthKey, range);
  }, [anchorMonthKey, range, loadDayQuality]);

  useDbSubscription(["entries", "day_logs"], () => {
    void loadDayQuality(anchorMonthKey, range);
  });

  return {
    range,
    setRange,
    stats,
    loading,
  };
}
