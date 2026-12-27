import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { AutoGrowTextarea } from "../../shared/AutoGrowTextarea";
import { useDbSubscription } from "../../db/events";
import {
  getStackEventsForRange,
  getTrackerLogsForRange,
  upsertTrackerLog,
} from "../../db/repositories/trackersRepo";
import type {
  Tracker,
  TrackerLog,
  TrackerStackEvent,
} from "../../db/types";
import {
  addMonthsToMonthKey,
  getDaysInMonthCount,
  MONTH_SHORT_NAMES,
  parseMonthKey,
} from "../../shared/calendarUtils";
import { formatMinutes } from "../../shared/timeParser";
import {
  formatDuration,
  isValidCalendarDay,
  parseTrackerConfig,
} from "../../shared/trackerUtils";

interface TrackerSheetModalProps {
  open: boolean;
  trackers: Tracker[];
  initialTrackerId: string | null;
  anchorDate: string;
  onClose: () => void;
}

function buildDateKey(
  year: number,
  monthIndex0: number,
  dayNumber: number
): string {
  const m = String(monthIndex0 + 1).padStart(2, "0");
  const d = String(dayNumber).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

export function TrackerSheetModal({
  open,
  trackers,
  initialTrackerId,
  anchorDate,
  onClose,
}: TrackerSheetModalProps) {
  const [selectedTrackerId, setSelectedTrackerId] = useState<string>("");
  const [monthCount, setMonthCount] = useState<4 | 6>(4);
  const [endMonthKey, setEndMonthKey] = useState<string>(() =>
    anchorDate.slice(0, 7)
  );
  const [logs, setLogs] = useState<TrackerLog[]>([]);
  const [stackEvents, setStackEvents] = useState<TrackerStackEvent[]>([]);
  const [inspectDateKey, setInspectDateKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [loading, setLoading] = useState(false);

  const wasOpenRef = useRef(false);
  const requestSeqRef = useRef(0);
  const trackersRef = useRef(trackers);
  trackersRef.current = trackers;

  // Reset view state only when the modal opens, not when the trackers array identity changes.
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;
    const list = trackersRef.current;
    setEndMonthKey(anchorDate.slice(0, 7));
    if (initialTrackerId && list.some((t) => t.id === initialTrackerId)) {
      setSelectedTrackerId(initialTrackerId);
    } else if (list.length > 0) {
      setSelectedTrackerId((prev) =>
        list.some((t) => t.id === prev) ? prev : list[0].id
      );
    }
    setInspectDateKey(null);
  }, [open, initialTrackerId, anchorDate]);

  // If the selected tracker disappears (archived/deleted), fall back to the first one.
  useEffect(() => {
    if (!open || trackers.length === 0) return;
    setSelectedTrackerId((prev) =>
      trackers.some((t) => t.id === prev) ? prev : trackers[0].id
    );
  }, [open, trackers]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
        if (activeTag === "TEXTAREA" || activeTag === "INPUT") {
          return;
        }
        onClose();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const selectedTracker = useMemo(
    () => trackers.find((t) => t.id === selectedTrackerId) ?? null,
    [trackers, selectedTrackerId]
  );

  const monthColumns = useMemo(() => {
    const cols: Array<{
      monthKey: string;
      year: number;
      monthIndex0: number;
      label: string;
    }> = [];
    for (let offset = -(monthCount - 1); offset <= 0; offset++) {
      const mk = addMonthsToMonthKey(endMonthKey, offset);
      const { year, monthIndex0 } = parseMonthKey(mk);
      cols.push({
        monthKey: mk,
        year,
        monthIndex0,
        label: `${MONTH_SHORT_NAMES[monthIndex0]} ${String(year).slice(2)}`,
      });
    }
    return cols;
  }, [endMonthKey, monthCount]);

  const loadSheetData = useCallback(async () => {
    if (!open || !selectedTracker) return;
    const firstCol = monthColumns[0];
    const lastCol = monthColumns[monthColumns.length - 1];
    const startDate = buildDateKey(firstCol.year, firstCol.monthIndex0, 1);
    const endDate = buildDateKey(
      lastCol.year,
      lastCol.monthIndex0,
      getDaysInMonthCount(lastCol.year, lastCol.monthIndex0)
    );

    const seq = ++requestSeqRef.current;
    setLoading(true);
    try {
      const [loadedLogs, loadedEvents] = await Promise.all([
        getTrackerLogsForRange(selectedTracker.id, startDate, endDate),
        selectedTracker.metric_type === "stack"
          ? getStackEventsForRange(selectedTracker.id, startDate, endDate)
          : Promise.resolve([]),
      ]);
      if (seq !== requestSeqRef.current) return;
      setLogs(loadedLogs);
      setStackEvents(loadedEvents);
    } catch (err) {
      console.error("Failed to load multi-month tracker sheet:", err);
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [open, selectedTracker, monthColumns]);

  useEffect(() => {
    void loadSheetData();
  }, [loadSheetData]);

  useDbSubscription(["habits"], () => {
    void loadSheetData();
  });

  const logsByDate = useMemo(() => {
    const map = new Map<string, TrackerLog>();
    for (const l of logs) map.set(l.log_date, l);
    return map;
  }, [logs]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, TrackerStackEvent[]>();
    for (const ev of stackEvents) {
      const list = map.get(ev.log_date);
      if (list) list.push(ev);
      else map.set(ev.log_date, [ev]);
    }
    return map;
  }, [stackEvents]);

  if (!open) return null;

  const config = selectedTracker
    ? parseTrackerConfig(selectedTracker.config_json)
    : {};
  const stackLegend =
    selectedTracker?.metric_type === "stack" && config.stackItems?.length
      ? config.stackItems.map((i) => `${i.key}=${i.label}`).join(", ")
      : null;

  function renderCellDisplay(dateKey: string): string {
    if (!selectedTracker) return "";
    if (selectedTracker.metric_type === "stack") {
      const evs = eventsByDate.get(dateKey) ?? [];
      if (evs.length === 0) return "";
      const uniqueKeys = Array.from(new Set(evs.map((e) => e.item_key)));
      return uniqueKeys.join(", ");
    }

    const log = logsByDate.get(dateKey);
    if (!log || log.value === null) return "";

    switch (selectedTracker.metric_type) {
      case "boolean":
        if (log.value >= 1) return "×";
        return config.habitPolarity === "avoid" ? "!" : "";
      case "count":
      case "number":
        return String(log.value);
      case "time":
        return formatMinutes(log.value);
      case "duration":
        return formatDuration(log.value);
      default:
        return String(log.value);
    }
  }

  async function saveNoteValue() {
    if (!selectedTracker || !inspectDateKey) return;
    await upsertTrackerLog(selectedTracker.id, inspectDateKey, {
      note: noteDraft,
    });
    await loadSheetData();
    setInspectDateKey(null);
  }

  async function saveInspectedNote(e: React.FormEvent) {
    e.preventDefault();
    await saveNoteValue();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Multi-Month Paper Tracker Sheet"
        className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-lg border p-5 shadow-lg"
        style={{
          backgroundColor: "var(--paper-elevated)",
          borderColor: "var(--paper-rule-strong)",
        }}
      >
        {/* Header Bar */}
        <div
          className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-3"
          style={{ borderColor: "var(--paper-rule)" }}
        >
          <div className="flex flex-wrap items-center gap-3">
            <h2
              className="font-serif text-xl font-semibold"
              style={{ color: "var(--ink-primary)" }}
            >
              Tracker Sheet
            </h2>
            {loading && (logs.length > 0 || stackEvents.length > 0) && (
              <span
                className="font-mono text-[11px]"
                style={{ color: "var(--ink-muted)" }}
              >
                Updating…
              </span>
            )}

            <select
              aria-label="Select tracker"
              value={selectedTrackerId}
              onChange={(e) => {
                setSelectedTrackerId(e.target.value);
                setInspectDateKey(null);
              }}
              className="rounded border px-2.5 py-1 text-sm focus:outline-none"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--paper-rule-strong)",
                color: "var(--ink-primary)",
              }}
            >
              {trackers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <div
              className="flex items-center rounded border"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--paper-rule)",
              }}
            >
              <button
                type="button"
                aria-label="Previous month window"
                onClick={() =>
                  setEndMonthKey((mk) => addMonthsToMonthKey(mk, -1))
                }
                className="flex h-7 w-7 items-center justify-center"
                style={{ color: "var(--ink-secondary)" }}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span
                className="border-x px-2 font-mono text-xs"
                style={{
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-primary)",
                }}
              >
                {endMonthKey}
              </span>
              <button
                type="button"
                aria-label="Next month window"
                onClick={() =>
                  setEndMonthKey((mk) => addMonthsToMonthKey(mk, 1))
                }
                className="flex h-7 w-7 items-center justify-center"
                style={{ color: "var(--ink-secondary)" }}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div
              className="flex rounded border p-0.5"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--paper-rule)",
              }}
            >
              {([4, 6] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setMonthCount(cnt)}
                  className="rounded px-2 py-0.5 font-mono text-xs"
                  style={{
                    backgroundColor:
                      monthCount === cnt
                        ? "var(--paper-elevated)"
                        : "transparent",
                    color:
                      monthCount === cnt
                        ? "var(--ink-primary)"
                        : "var(--ink-muted)",
                  }}
                >
                  {cnt}M
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {stackLegend && (
              <span
                className="hidden rounded border px-2 py-1 font-mono text-[11px] md:inline"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-secondary)",
                }}
              >
                {stackLegend}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Tracker Sheet"
              className="flex h-7 w-7 items-center justify-center rounded border"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--paper-rule)",
                color: "var(--ink-secondary)",
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 1-31 Paper Table */}
        <div className="flex-1 overflow-auto">
          {loading && logs.length === 0 && stackEvents.length === 0 ? (
            <p className="py-6 text-xs" style={{ color: "var(--ink-muted)" }}>
              Loading tracker sheet…
            </p>
          ) : (
            <table
              className="w-full border-collapse text-xs"
              style={{ borderColor: "var(--paper-rule-strong)" }}
            >
              <thead>
                <tr style={{ backgroundColor: "var(--paper-surface)" }}>
                  <th
                    className="sticky top-0 left-0 z-10 w-12 border px-2 py-1.5 text-center font-mono"
                    style={{
                      backgroundColor: "var(--paper-surface)",
                      borderColor: "var(--paper-rule-strong)",
                      color: "var(--ink-secondary)",
                    }}
                  >
                    Day
                  </th>
                  {monthColumns.map((col) => (
                    <th
                      key={col.monthKey}
                      className="sticky top-0 border px-3 py-1.5 text-left font-serif text-sm font-semibold"
                      style={{
                        backgroundColor: "var(--paper-surface)",
                        borderColor: "var(--paper-rule-strong)",
                        color: "var(--ink-primary)",
                      }}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {Array.from({ length: 31 }, (_, idx) => {
                  const dayNum = idx + 1;
                  return (
                    <tr key={dayNum}>
                      <td
                        className="sticky left-0 border px-2 py-1 text-center font-mono font-medium"
                        style={{
                          backgroundColor: "var(--paper-surface)",
                          borderColor: "var(--paper-rule)",
                          color: "var(--ink-secondary)",
                        }}
                      >
                        {dayNum}
                      </td>

                      {monthColumns.map((col) => {
                        const valid = isValidCalendarDay(
                          col.year,
                          col.monthIndex0,
                          dayNum
                        );
                        if (!valid) {
                          return (
                            <td
                              key={`${col.monthKey}-${dayNum}`}
                              className="border px-3 py-1 font-mono text-[11px]"
                              style={{
                                backgroundColor: "var(--paper-surface)",
                                borderColor: "var(--paper-rule)",
                                color: "var(--ink-muted)",
                              }}
                            >
                              NA
                            </td>
                          );
                        }

                        const dateKey = buildDateKey(
                          col.year,
                          col.monthIndex0,
                          dayNum
                        );
                        const displayVal = renderCellDisplay(dateKey);
                        const log = logsByDate.get(dateKey);
                        const hasNote = Boolean(log?.note?.trim());

                        return (
                          <td
                            key={dateKey}
                            className="relative border px-2.5 py-1 font-mono"
                            style={{
                              borderColor: "var(--paper-rule)",
                              backgroundColor:
                                inspectDateKey === dateKey
                                  ? "var(--paper-surface)"
                                  : "transparent",
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setInspectDateKey(dateKey);
                                setNoteDraft(log?.note ?? "");
                              }}
                              title={
                                hasNote
                                  ? `Note: ${log?.note}`
                                  : `Inspect / add note for ${dateKey}`
                              }
                              className="flex w-full items-center justify-between gap-1 text-left"
                              style={{ color: "var(--ink-primary)" }}
                            >
                              <span className="truncate">
                                {displayVal || (
                                  <span style={{ color: "var(--ink-muted)" }}>
                                    ·
                                  </span>
                                )}
                              </span>
                              {hasNote && (
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{
                                    backgroundColor: "var(--ink-accent)",
                                  }}
                                />
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Bottom Inspection / Note Editor Bar */}
        {inspectDateKey && selectedTracker && (
          <form
            onSubmit={(e) => {
              const active = document.activeElement as HTMLElement | null;
              void saveInspectedNote(e);
              active?.blur();
            }}
            className="mt-3 flex flex-wrap items-center gap-2 rounded border px-3 py-2"
            style={{
              backgroundColor: "var(--paper-surface)",
              borderColor: "var(--paper-rule-strong)",
            }}
          >
            <span
              className="font-mono text-xs font-medium"
              style={{ color: "var(--ink-primary)" }}
            >
              {inspectDateKey}
            </span>
            {selectedTracker.metric_type === "stack" && (
              <span
                className="font-mono text-[11px]"
                style={{ color: "var(--ink-secondary)" }}
              >
                {(eventsByDate.get(inspectDateKey) ?? [])
                  .map((ev) => `${ev.item_key} ${formatMinutes(ev.logged_at)}`)
                  .join(" · ") || "No stack logs"}
              </span>
            )}
            <AutoGrowTextarea
              rows={1}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              onEnterSave={saveNoteValue}
              placeholder="Observation note for this day… (Enter to save, Shift+Enter newline)"
              className="min-w-[200px] flex-1 rounded border px-2.5 py-1 text-xs italic focus:outline-none"
              style={{
                backgroundColor: "var(--paper-elevated)",
                borderColor:
                  noteDraft !== (logsByDate.get(inspectDateKey)?.note ?? "")
                    ? "var(--ink-accent)"
                    : "var(--paper-rule)",
                color: "var(--ink-primary)",
              }}
            />
            {noteDraft !== (logsByDate.get(inspectDateKey)?.note ?? "") && (
              <span
                className="font-mono text-[10px]"
                style={{ color: "var(--ink-accent)" }}
              >
                Unsaved · press Enter
              </span>
            )}
            <button
              type="submit"
              className="rounded border px-3 py-1 text-xs font-medium transition-opacity hover:opacity-90"
              style={{
                backgroundColor: "var(--btn-primary-bg)",
                borderColor: "var(--btn-primary-border)",
                color: "var(--btn-primary-fg)",
              }}
            >
              Save Note
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
