import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDbSubscription } from "../../db/events";
import { getPomodoroStatsInRange } from "../../db/repositories/pomodoroRepo";
import type { PomodoroDailyRollup } from "../../db/types";
import {
  buildPomodoroHistorySeries,
  getPomodoroHistoryBounds,
  summarizePomodoroHistory,
  type PomodoroHistoryRange,
} from "../../shared/pomodoroAnalyticsUtils";

export function usePomodoroHistory(
  range: PomodoroHistoryRange,
  anchorDate: string
) {
  const bounds = useMemo(
    () => getPomodoroHistoryBounds(range, anchorDate),
    [range, anchorDate]
  );
  const [rollups, setRollups] = useState<PomodoroDailyRollup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seqRef = useRef(0);

  const load = useCallback(async () => {
    const seq = ++seqRef.current;
    try {
      const rows = await getPomodoroStatsInRange(
        bounds.startDate,
        bounds.endDate
      );
      if (seq !== seqRef.current) return;
      setRollups(rows);
      setError(null);
    } catch (e) {
      if (seq !== seqRef.current) return;
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, [bounds.startDate, bounds.endDate]);

  useEffect(() => {
    setLoading(true);
    void load();
    return () => {
      seqRef.current++;
    };
  }, [load]);

  useDbSubscription(["pomodoro"], () => {
    void load();
  });

  const series = useMemo(
    () => buildPomodoroHistorySeries(rollups, range, anchorDate),
    [rollups, range, anchorDate]
  );
  const summary = useMemo(() => summarizePomodoroHistory(rollups), [rollups]);

  return { bounds, series, summary, loading, error };
}
