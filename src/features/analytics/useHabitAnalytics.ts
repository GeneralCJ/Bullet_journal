import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDbSubscription } from "../../db/events";
import {
  getDailyCellsForRange,
  getDurationSeries,
  getMonthlyAdherenceSummary,
  getNumericOrTime1MSeries,
  getStackAnalytics,
  getTrackerKpiSummary,
  getWeeklyBandSeries,
  type DailyCellRecord,
  type DailyMetricPoint,
  type DurationAggregatePoint,
  type PeriodAdherencePoint,
  type StackDaySummary,
  type StackItemAdherence,
  type TrackerKpiSummary,
  type WeeklyBandPoint,
} from "../../db/repositories/analyticsRepo";
import {
  getDailyCompletionStatsInRange,
  type DailyCompletionStat,
} from "../../db/repositories/dayLogsRepo";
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
  const [monthlyAdherence, setMonthlyAdherence] = useState<
    PeriodAdherencePoint[]
  >([]);
  const [stackData, setStackData] = useState<{
    itemAdherence: StackItemAdherence[];
    dailySummaries: StackDaySummary[];
  }>({ itemAdherence: [], dailySummaries: [] });
  const [dayQualityStats, setDayQualityStats] = useState<DailyCompletionStat[]>(
    []
  );
  const [loading, setLoading] = useState(true);

  const requestSeqRef = useRef(0);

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
    try {
      const loadedAll = await listTrackers(true);
      if (seq !== requestSeqRef.current) return;
      setAllTrackers(loadedAll);
      const loadedTrackers = loadedAll.filter((t) => t.archived === 0);

      const activeTracker =
        loadedTrackers.find((t) => t.id === selectedTrackerId) ??
        loadedTrackers[0] ??
        null;

      if (activeTracker && activeTracker.id !== selectedTrackerId) {
        setSelectedTrackerId(activeTracker.id);
      }

      const dayWin = getHeatmapWindow(anchorDate.slice(0, 7), range);
      const dayStatsPromise = getDailyCompletionStatsInRange(
        dayWin.startDate,
        dayWin.endDate
      );

      if (!activeTracker) {
        const stats = await dayStatsPromise;
        if (seq !== requestSeqRef.current) return;
        setDayQualityStats(stats);
        setKpi(null);
        return;
      }

      const bounds = getAnalyticsDateBounds(range, anchorDate);
      const kpiPromise = getTrackerKpiSummary(activeTracker, range, anchorDate);

      if (
        activeTracker.metric_type === "number" ||
        activeTracker.metric_type === "time"
      ) {
        if (range === "1M") {
          const [kpiRes, seriesRes, dayStats] = await Promise.all([
            kpiPromise,
            getNumericOrTime1MSeries(activeTracker, anchorDate),
            dayStatsPromise,
          ]);
          if (seq !== requestSeqRef.current) return;
          setKpi(kpiRes);
          setDailySeries(seriesRes);
          setWeeklyBandSeries([]);
          setDayQualityStats(dayStats);
        } else {
          const [kpiRes, bandRes, dayStats] = await Promise.all([
            kpiPromise,
            getWeeklyBandSeries(activeTracker, range, anchorDate),
            dayStatsPromise,
          ]);
          if (seq !== requestSeqRef.current) return;
          setKpi(kpiRes);
          setWeeklyBandSeries(bandRes);
          setDailySeries([]);
          setDayQualityStats(dayStats);
        }
      } else if (activeTracker.metric_type === "duration") {
        const [kpiRes, durRes, dayStats] = await Promise.all([
          kpiPromise,
          getDurationSeries(activeTracker.id, range, anchorDate),
          dayStatsPromise,
        ]);
        if (seq !== requestSeqRef.current) return;
        setKpi(kpiRes);
        setDurationSeries(durRes);
        setDayQualityStats(dayStats);
      } else if (activeTracker.metric_type === "stack") {
        const [kpiRes, sRes, dayStats] = await Promise.all([
          kpiPromise,
          getStackAnalytics(activeTracker, range, anchorDate),
          dayStatsPromise,
        ]);
        if (seq !== requestSeqRef.current) return;
        setKpi(kpiRes);
        setStackData(sRes);
        setDayQualityStats(dayStats);
      } else {
        // boolean or count
        const heatmapEndDate =
          range === "1M" ? bounds.endDate : dayWin.endDate;
        const [kpiRes, cellsRes, monthlyRes, dayStats] = await Promise.all([
          kpiPromise,
          getDailyCellsForRange(
            activeTracker.id,
            bounds.startDate,
            heatmapEndDate
          ),
          range === "1Y"
            ? getMonthlyAdherenceSummary(activeTracker, anchorDate)
            : Promise.resolve([]),
          dayStatsPromise,
        ]);
        if (seq !== requestSeqRef.current) return;
        setKpi(kpiRes);
        setDailyCells(cellsRes);
        setMonthlyAdherence(monthlyRes);
        setDayQualityStats(dayStats);
      }
    } catch (err) {
      console.error("Failed to load habit analytics:", err);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [anchorDate, range, selectedTrackerId]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  useDbSubscription(["habits", "entries", "day_logs"], () => {
    void loadAnalytics();
  });

  const saveTracker = useCallback(
    async (editingId: string | null, input: CreateTrackerInput) => {
      if (editingId) {
        await updateTracker(editingId, input);
      } else {
        const created = await createTracker(input);
        setSelectedTrackerId(created.id);
      }
      await loadAnalytics();
    },
    [loadAnalytics]
  );

  const setTrackerArchived = useCallback(
    async (id: string, archived: boolean) => {
      await archiveTracker(id, archived);
      await loadAnalytics();
    },
    [loadAnalytics]
  );

  const deleteTracker = useCallback(
    async (id: string) => {
      await softDeleteTracker(id);
      await loadAnalytics();
    },
    [loadAnalytics]
  );

  return {
    trackers,
    archivedTrackers,
    selectedTracker,
    selectedTrackerId: selectedTracker?.id ?? "",
    setSelectedTrackerId,
    range,
    setRange,
    kpi,
    dailySeries,
    weeklyBandSeries,
    durationSeries,
    dailyCells,
    monthlyAdherence,
    stackData,
    dayQualityStats,
    loading,
    saveTracker,
    setTrackerArchived,
    deleteTracker,
  };
}
