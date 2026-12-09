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

      if (!activeTracker) {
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
        const [kpiRes, durRes] = await Promise.all([
          kpiPromise,
          getDurationSeries(activeTracker.id, range, anchorDate),
        ]);
        if (seq !== requestSeqRef.current) return;
        setKpi(kpiRes);
        setDurationSeries(durRes);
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
        const heatmapEndDate = dayWin.endDate;
        const [kpiRes, cellsRes, monthlyRes] = await Promise.all([
          kpiPromise,
          getDailyCellsForRange(
            activeTracker.id,
            heatmapStart,
            heatmapEndDate
          ),
          range === "1Y"
            ? getMonthlyAdherenceSummary(activeTracker, anchorDate)
            : Promise.resolve([]),
        ]);
        if (seq !== requestSeqRef.current) return;
        setKpi(kpiRes);
        setDailyCells(cellsRes);
        setMonthlyAdherence(monthlyRes);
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

  useDbSubscription(["habits"], () => {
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
    loading,
    saveTracker,
    setTrackerArchived,
    deleteTracker,
  };
}
