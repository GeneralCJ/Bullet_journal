import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isTauriRuntime, useDbSubscription } from "../../db/events";
import {
  getBooleanTrendSeries,
  getCountSeries,
  getDailyCellsForRange,
  getDurationSeries,
  getNumericOrTime1MSeries,
  getStackAnalytics,
  getTrackerKpiSummary,
  getWeekdayBreakdown,
  getWeeklyBandSeries,
  type CountSeriesPoint,
  type DailyCellRecord,
  type DailyMetricPoint,
  type DurationAggregatePoint,
  type StackAnalytics,
  type TrackerKpiSummary,
  type WeekdayBreakdownPoint,
  type WeeklyBandPoint,
} from "../../db/repositories/analyticsRepo";
import {
  archiveTracker,
  createTracker,
  listTrackers,
  softDeleteTracker,
  updateTracker,
  type CreateTrackerInput,
} from "../../db/repositories/trackersRepo";
import type { Tracker } from "../../db/types";
import {
  getAnalyticsDateBounds,
  type AnalyticsRange,
} from "../../shared/analyticsUtils";
import { getHeatmapWindow } from "../../shared/calendarUtils";

const EMPTY_ARRAY: never[] = [];
const EMPTY_STACK: StackAnalytics = {
  itemAdherence: [],
  dailySummaries: [],
  dailyCompletionSeries: [],
  timeScatterEvents: [],
};
type BooleanTrendResult = Awaited<ReturnType<typeof getBooleanTrendSeries>>;
const EMPTY_BOOLEAN: BooleanTrendResult = { points: [], avoidStreak: [] };

export function useHabitAnalytics(
  initialTrackerId: string | null,
  anchorDate: string
) {
  const [allTrackers, setAllTrackers] = useState<Tracker[]>([]);
  const [selectedTrackerId, setSelectedTrackerId] = useState<string>(
    initialTrackerId ?? ""
  );
  const [range, setRange] = useState<AnalyticsRange>("1M");
  const [kpi, setKpi] = useState<TrackerKpiSummary | null>(null);
  const [dailySeries, setDailySeries] = useState<DailyMetricPoint[]>([]);
  const [weeklyBandSeries, setWeeklyBandSeries] = useState<WeeklyBandPoint[]>(
    []
  );
  const [durationSeries, setDurationSeries] = useState<
    DurationAggregatePoint[]
  >([]);
  const [dailyCells, setDailyCells] = useState<DailyCellRecord[]>([]);
  const [countSeries, setCountSeries] = useState<CountSeriesPoint[]>([]);
  const [booleanTrend, setBooleanTrend] =
    useState<BooleanTrendResult>(EMPTY_BOOLEAN);
  const [weekdayBreakdown, setWeekdayBreakdown] = useState<
    WeekdayBreakdownPoint[]
  >([]);
  const [stackData, setStackData] = useState<StackAnalytics>(EMPTY_STACK);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Identifies which tracker/range/date the stored series belong to, so stale data is never shown.
  const [loadedKey, setLoadedKey] = useState("");

  const requestSeqRef = useRef(0);
  const selectedIdRef = useRef(selectedTrackerId);
  selectedIdRef.current = selectedTrackerId;
  const autoSelectedRef = useRef<string | null>(null);

  useEffect(() => {
    if (initialTrackerId) {
      setSelectedTrackerId(initialTrackerId);
    }
  }, [initialTrackerId]);

  const trackers = useMemo(
    () => allTrackers.filter((t) => t.archived === 0),
    [allTrackers]
  );

  const archivedTrackers = useMemo(
    () => allTrackers.filter((t) => t.archived === 1),
    [allTrackers]
  );

  const selectedTracker = useMemo(
    () =>
      trackers.find((t) => t.id === selectedTrackerId) ?? trackers[0] ?? null,
    [trackers, selectedTrackerId]
  );

  const loadAnalytics = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const loadedAll = await listTrackers(true);
      if (seq !== requestSeqRef.current) return;
      setAllTrackers(loadedAll);
      const loadedTrackers = loadedAll.filter((t) => t.archived === 0);
      const wantedId = selectedIdRef.current;

      const activeTracker =
        loadedTrackers.find((t) => t.id === wantedId) ??
        loadedTrackers[0] ??
        null;

      if (activeTracker && activeTracker.id !== wantedId) {
        // This load already targets the fallback; the selection effect must not reload again.
        autoSelectedRef.current = activeTracker.id;
        selectedIdRef.current = activeTracker.id;
        setSelectedTrackerId(activeTracker.id);
      }

      const dayWin = getHeatmapWindow(anchorDate.slice(0, 7), range);

      if (!activeTracker) {
        setKpi(null);
        setLoadedKey("");
        return;
      }

      const bounds = getAnalyticsDateBounds(range, anchorDate);
      const kpiPromise = getTrackerKpiSummary(activeTracker, range, anchorDate);

      if (
        activeTracker.metric_type === "number" ||
        activeTracker.metric_type === "time"
      ) {
        if (range === "1M") {
          const [kpiRes, seriesRes] = await Promise.all([
            kpiPromise,
            getNumericOrTime1MSeries(activeTracker, anchorDate),
          ]);
          if (seq !== requestSeqRef.current) return;
          setKpi(kpiRes);
          setDailySeries(seriesRes);
          setWeeklyBandSeries([]);
        } else {
          const [kpiRes, bandRes] = await Promise.all([
            kpiPromise,
            getWeeklyBandSeries(activeTracker, range, anchorDate),
          ]);
          if (seq !== requestSeqRef.current) return;
          setKpi(kpiRes);
          setWeeklyBandSeries(bandRes);
          setDailySeries([]);
        }
      } else if (activeTracker.metric_type === "duration") {
        const [kpiRes, durRes, weekdayRes] = await Promise.all([
          kpiPromise,
          getDurationSeries(activeTracker, range, anchorDate),
          getWeekdayBreakdown(activeTracker, range, anchorDate),
        ]);
        if (seq !== requestSeqRef.current) return;
        setKpi(kpiRes);
        setDurationSeries(durRes);
        setWeekdayBreakdown(weekdayRes);
      } else if (activeTracker.metric_type === "stack") {
        const [kpiRes, sRes] = await Promise.all([
          kpiPromise,
          getStackAnalytics(activeTracker, range, anchorDate),
        ]);
        if (seq !== requestSeqRef.current) return;
        setKpi(kpiRes);
        setStackData(sRes);
      } else {
        // boolean or count — include full calendar month when 1M so Month Card has all days
        const heatmapStart =
          dayWin.startDate < bounds.startDate
            ? dayWin.startDate
            : bounds.startDate;
        const heatmapEndDate =
          dayWin.endDate < anchorDate ? dayWin.endDate : anchorDate;
        const isCount = activeTracker.metric_type === "count";
        const [kpiRes, cellsRes, weekdayRes, countRes, boolRes] =
          await Promise.all([
            kpiPromise,
            getDailyCellsForRange(
              activeTracker.id,
              heatmapStart,
              heatmapEndDate
            ),
            getWeekdayBreakdown(activeTracker, range, anchorDate),
            isCount
              ? getCountSeries(activeTracker, range, anchorDate)
              : Promise.resolve<CountSeriesPoint[]>([]),
            isCount
              ? Promise.resolve(EMPTY_BOOLEAN)
              : getBooleanTrendSeries(activeTracker, range, anchorDate),
          ]);
        if (seq !== requestSeqRef.current) return;
        setKpi(kpiRes);
        setDailyCells(cellsRes);
        setWeekdayBreakdown(weekdayRes);
        setCountSeries(countRes);
        setBooleanTrend(boolRes);
      }
      setLoadedKey(`${activeTracker.id}|${range}|${anchorDate}`);
    } catch (err) {
      console.error("Failed to load habit analytics:", err);
      if (seq === requestSeqRef.current) {
        setError("Could not load analytics from SQLite.");
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [anchorDate, range]);

  useEffect(() => {
    if (autoSelectedRef.current === selectedTrackerId) {
      autoSelectedRef.current = null;
      return;
    }
    void loadAnalytics();
  }, [loadAnalytics, selectedTrackerId]);

  useDbSubscription(["habits"], () => {
    void loadAnalytics();
  });

  // Tauri's db-changed event also reaches this window; reload manually only in the browser.
  const reloadIfNeeded = useCallback(async () => {
    if (!isTauriRuntime()) await loadAnalytics();
  }, [loadAnalytics]);

  const saveTracker = useCallback(
    async (editingId: string | null, input: CreateTrackerInput) => {
      if (editingId) {
        await updateTracker(editingId, input);
        await reloadIfNeeded();
      } else {
        const created = await createTracker(input);
        // Selecting the new tracker re-triggers the load effect.
        selectedIdRef.current = created.id;
        setSelectedTrackerId(created.id);
      }
    },
    [reloadIfNeeded]
  );

  const setTrackerArchived = useCallback(
    async (id: string, archived: boolean) => {
      await archiveTracker(id, archived);
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const deleteTracker = useCallback(
    async (id: string) => {
      await softDeleteTracker(id);
      await reloadIfNeeded();
    },
    [reloadIfNeeded]
  );

  const fresh =
    loadedKey !== "" &&
    loadedKey === `${selectedTracker?.id ?? ""}|${range}|${anchorDate}`;

  return {
    trackers,
    archivedTrackers,
    selectedTracker,
    selectedTrackerId: selectedTracker?.id ?? "",
    setSelectedTrackerId,
    range,
    setRange,
    kpi: fresh ? kpi : null,
    dailySeries: fresh ? dailySeries : EMPTY_ARRAY,
    weeklyBandSeries: fresh ? weeklyBandSeries : EMPTY_ARRAY,
    durationSeries: fresh ? durationSeries : EMPTY_ARRAY,
    dailyCells: fresh ? dailyCells : EMPTY_ARRAY,
    countSeries: fresh ? countSeries : EMPTY_ARRAY,
    booleanTrend: fresh ? booleanTrend : EMPTY_BOOLEAN,
    weekdayBreakdown: fresh ? weekdayBreakdown : EMPTY_ARRAY,
    stackData: fresh ? stackData : EMPTY_STACK,
    loading,
    error,
    saveTracker,
    setTrackerArchived,
    deleteTracker,
  };
}
