import { useCallback, useEffect, useState } from "react";
import { useDbSubscription } from "../../db/events";
import {
  getDailyCompletionStatsInRange,
  type DailyCompletionStat,
} from "../../db/repositories/dayLogsRepo";
import { getPomodoroStatsInRange } from "../../db/repositories/pomodoroRepo";
import type { PomodoroDailyRollup } from "../../db/types";
import { getHeatmapWindow, type HeatmapRange } from "../../shared/calendarUtils";

export function useDayQuality(anchorMonthKey: string) {
  const [range, setRange] = useState<HeatmapRange>("6M");
  const [stats, setStats] = useState<DailyCompletionStat[]>([]);
  const [pomodoroRollups, setPomodoroRollups] = useState<PomodoroDailyRollup[]>(
    []
  );
  const [loading, setLoading] = useState(true);

  const loadDayQuality = useCallback(
    async (monthKey: string, nextRange: HeatmapRange) => {
      try {
        const win = getHeatmapWindow(monthKey, nextRange);
        const [rows, rollups] = await Promise.all([
          getDailyCompletionStatsInRange(win.startDate, win.endDate),
          getPomodoroStatsInRange(win.startDate, win.endDate),
        ]);
        setStats(rows);
        setPomodoroRollups(rollups);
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

  useDbSubscription(["entries", "day_logs", "pomodoro"], () => {
    void loadDayQuality(anchorMonthKey, range);
  });

  return {
    range,
    setRange,
    stats,
    pomodoroRollups,
    loading,
  };
}
