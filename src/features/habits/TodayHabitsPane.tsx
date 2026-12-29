import { useEffect, useRef, useState } from "react";
import {
  Archive,
  BarChart3,
  Check,
  Clock,
  Minus,
  Pencil,
  PenLine,
  Plus,
  Table2,
  X,
} from "lucide-react";
import type {
  Tracker,
  TrackerLog,
  TrackerStackEvent,
} from "../../db/types";
import { formatMinutes } from "../../shared/timeParser";
import {
  formatCountdownBadge,
  formatDuration,
  getCurrentMinutesFromMidnight,
  parseHHMMToMinutes,
  parseTrackerConfig,
} from "../../shared/trackerUtils";
import type { SparklinePoint } from "../../db/repositories/analyticsRepo";
import { HabitSparkline } from "./HabitSparkline";
import { TrackerModal } from "./TrackerModal";
import { TrackerSheetModal } from "./TrackerSheetModal";
import { AutoGrowTextarea } from "../../shared/AutoGrowTextarea";
import { handleEnterOnlyKeyDown } from "../../shared/enterSave";
import { EndpaperEmblem } from "../../shared/EndpaperMotif";
import { useHabits } from "./useHabits";

interface TodayHabitsPaneProps {
  selectedDate: string;
  onOpenSheet?: (trackerId?: string) => void;
  onOpenGraph?: (trackerId?: string) => void;
  showMotif?: boolean;
}

interface TrackerCardProps {
  tracker: Tracker;
  selectedDate: string;
  log: TrackerLog | undefined;
  stackEvents: TrackerStackEvent[];
  rollingAvg: number | null | undefined;
  streak: number | undefined;
  sparkline: SparklinePoint[] | undefined;
  onLogValue: (trackerId: string, value: number | null) => Promise<void>;
  onIncrementValue: (
    trackerId: string,
    delta: number,
    minValue?: number | null
  ) => Promise<void>;
  onLogNote: (trackerId: string, note: string) => Promise<void>;
  onLogStackChip: (trackerId: string, itemKey: string) => Promise<void>;
  onEditStackEventTime: (eventId: string, hhmm: string) => Promise<boolean>;
  onRemoveStackEvent: (eventId: string) => Promise<void>;
  onEditTracker: (tracker: Tracker) => void;
  onArchiveTracker: (id: string) => Promise<void>;
  onOpenSheet?: (trackerId: string) => void;
  onOpenGraph?: (trackerId: string) => void;
}

function TrackerCard({
  tracker,
  selectedDate,
  log,
  stackEvents,
  rollingAvg,
  streak,
  sparkline,
  onLogValue,
  onIncrementValue,
  onLogNote,
  onLogStackChip,
  onEditStackEventTime,
  onRemoveStackEvent,
  onEditTracker,
  onArchiveTracker,
  onOpenSheet,
  onOpenGraph,
}: TrackerCardProps) {
  const config = parseTrackerConfig(tracker.config_json);
  const isAvoid = config.habitPolarity === "avoid";
  const isLteTarget = config.targetDirection === "lte" || isAvoid;
  const countdownText = formatCountdownBadge(
    config.countdownDate,
    config.countdownLabel,
    selectedDate
  );

  const savedNumber =
    log?.value !== null && log?.value !== undefined ? String(log.value) : "";
  const savedTime =
    log?.value !== null && log?.value !== undefined
      ? formatMinutes(log.value)
      : "";
  const savedDuration =
    log?.value !== null && log?.value !== undefined ? String(log.value) : "";
  const savedNote = log?.note ?? "";

  const [numberDraft, setNumberDraft] = useState(savedNumber);
  const [timeDraft, setTimeDraft] = useState(savedTime);
  const [durationDraft, setDurationDraft] = useState(savedDuration);
  const [noteOpen, setNoteOpen] = useState(Boolean(savedNote.trim()));
  const [noteDraft, setNoteDraft] = useState(savedNote);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editingEventTime, setEditingEventTime] = useState("");
  const [editingEventInvalid, setEditingEventInvalid] = useState(false);
  const contextKeyRef = useRef(`${tracker.id}:${selectedDate}`);

  const numberDirty = numberDraft !== savedNumber;
  const timeDirty = timeDraft !== savedTime;
  const durationDirty = durationDraft !== savedDuration;
  const noteDirty = noteDraft !== savedNote;

  // A draft is "user-edited" only if it diverged from the PREVIOUS saved value.
  // prevSaved refs update inside the effect (never during render), so the first
  // async DB load (saved "" -> "74") still syncs an untouched draft.
  const draftsRef = useRef({ numberDraft, timeDraft, durationDraft, noteDraft });
  draftsRef.current = { numberDraft, timeDraft, durationDraft, noteDraft };
  const prevSavedRef = useRef({ savedNumber, savedTime, savedDuration, savedNote });

  useEffect(() => {
    const nextKey = `${tracker.id}:${selectedDate}`;
    const contextChanged = contextKeyRef.current !== nextKey;
    contextKeyRef.current = nextKey;
    const prev = prevSavedRef.current;
    const drafts = draftsRef.current;

    if (contextChanged || drafts.numberDraft === prev.savedNumber) {
      setNumberDraft(savedNumber);
    }
    if (contextChanged || drafts.timeDraft === prev.savedTime) {
      setTimeDraft(savedTime);
    }
    if (contextChanged || drafts.durationDraft === prev.savedDuration) {
      setDurationDraft(savedDuration);
    }
    if (contextChanged || drafts.noteDraft === prev.savedNote) {
      setNoteDraft(savedNote);
      if (contextChanged) setNoteOpen(Boolean(savedNote.trim()));
    }
    prevSavedRef.current = { savedNumber, savedTime, savedDuration, savedNote };
  }, [savedNumber, savedTime, savedDuration, savedNote, selectedDate, tracker.id]);

  const currentVal = log?.value ?? null;
  const hasNote = Boolean(log?.note?.trim());

  async function commitNumber() {
    const trimmed = numberDraft.trim();
    if (!trimmed) {
      if (currentVal !== null) {
        await onLogValue(tracker.id, null);
      }
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed !== currentVal) {
      await onLogValue(tracker.id, parsed);
    }
  }

  async function commitTimeValue() {
    const trimmed = timeDraft.trim();
    if (!trimmed) {
      if (currentVal !== null) {
        await onLogValue(tracker.id, null);
      }
      return;
    }
    const mins = parseHHMMToMinutes(trimmed);
    if (mins !== null && mins !== currentVal) {
      await onLogValue(tracker.id, mins);
    }
  }

  async function commitDuration() {
    const trimmed = durationDraft.trim();
    if (!trimmed) {
      if (currentVal !== null) {
        await onLogValue(tracker.id, null);
      }
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed >= 0) {
      const rounded = Math.round(parsed);
      // Normalise the draft so a saved decimal doesn't stay "dirty".
      setDurationDraft(String(rounded));
      if (rounded !== currentVal) await onLogValue(tracker.id, rounded);
    }
  }

  async function commitNote() {
    if (noteDraft !== (log?.note ?? "")) {
      await onLogNote(tracker.id, noteDraft);
    }
  }

  return (
    <article
      className="group rounded-md border p-3.5"
      style={{
        backgroundColor: "var(--paper-elevated)",
        borderColor: "var(--paper-rule)",
      }}
    >
      {/* Card Top Row */}
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3
              className="text-sm font-medium"
              style={{ color: "var(--ink-primary)" }}
            >
              {tracker.name}
            </h3>
            {isAvoid && (
              <span
                className="rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--ink-red-deep)",
                  color: "var(--ink-red-deep)",
                }}
              >
                Avoid
              </span>
            )}
            {countdownText && (
              <span
                className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-muted)",
                }}
              >
                {countdownText}
              </span>
            )}
            {isAvoid &&
              tracker.metric_type !== "boolean" &&
              typeof streak === "number" &&
              streak > 0 && (
                <span
                  className="font-mono text-xs font-medium"
                  style={{ color: "var(--ink-green-deep)" }}
                >
                  {streak}d clean
                </span>
              )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {sparkline && (
            <HabitSparkline
              points={sparkline}
              variant={
                tracker.metric_type === "boolean" || isAvoid ? "ticks" : "line"
              }
              isAvoid={isAvoid}
              label={`${tracker.name}: last 30 days`}
            />
          )}
          <button
            type="button"
            onClick={() => setNoteOpen((prev) => !prev)}
            title="Daily observation note"
            aria-label="Toggle daily observation note"
            className="flex h-6 w-6 items-center justify-center rounded transition-opacity"
            style={{
              color: hasNote ? "var(--ink-accent)" : "var(--ink-muted)",
            }}
          >
            <PenLine className="h-3.5 w-3.5" />
          </button>

          {onOpenGraph && (
            <button
              type="button"
              onClick={() => onOpenGraph(tracker.id)}
              title="Open 1M / 6M / 1Y analytics graph"
              aria-label="Open analytics graph"
              className="flex h-6 w-6 items-center justify-center rounded opacity-0 transition-opacity group-hover:opacity-100"
              style={{ color: "var(--ink-muted)" }}
            >
              <BarChart3 className="h-3.5 w-3.5" />
            </button>
          )}

          {onOpenSheet && (
            <button
              type="button"
              onClick={() => onOpenSheet(tracker.id)}
              title="Open multi-month tracker sheet"
              aria-label="Open multi-month tracker sheet"
              className="flex h-6 w-6 items-center justify-center rounded opacity-0 transition-opacity group-hover:opacity-100"
              style={{ color: "var(--ink-muted)" }}
            >
              <Table2 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onEditTracker(tracker)}
            title="Edit tracker"
            aria-label="Edit tracker"
            className="flex h-6 w-6 items-center justify-center rounded opacity-0 transition-opacity group-hover:opacity-100"
            style={{ color: "var(--ink-muted)" }}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onArchiveTracker(tracker.id)}
            title="Archive tracker"
            aria-label="Archive tracker"
            className="flex h-6 w-6 items-center justify-center rounded opacity-0 transition-opacity group-hover:opacity-100"
            style={{ color: "var(--ink-muted)" }}
          >
            <Archive className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Type-Specific Control */}
      {tracker.metric_type === "boolean" && isAvoid && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onLogValue(tracker.id, currentVal === 1 ? null : 1)
              }
              className="flex h-8 items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors"
              style={{
                backgroundColor:
                  currentVal === 1
                    ? "var(--ink-green-deep)"
                    : "var(--paper-surface)",
                borderColor:
                  currentVal === 1
                    ? "var(--ink-green-deep)"
                    : "var(--paper-rule-strong)",
                color:
                  currentVal === 1
                    ? "var(--ink-on-semantic)"
                    : "var(--ink-primary)",
              }}
            >
              <Check className="h-3.5 w-3.5" />
              <span>Stayed Clean</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onLogValue(tracker.id, currentVal === 0 ? null : 0)
              }
              className="flex h-8 items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors"
              style={{
                backgroundColor:
                  currentVal === 0
                    ? "var(--ink-red-deep)"
                    : "var(--paper-surface)",
                borderColor:
                  currentVal === 0
                    ? "var(--ink-red-deep)"
                    : "var(--paper-rule-strong)",
                color:
                  currentVal === 0
                    ? "var(--ink-on-semantic)"
                    : "var(--ink-red-deep)",
              }}
            >
              <X className="h-3.5 w-3.5" />
              <span>Slipped</span>
            </button>
          </div>

          {typeof streak === "number" && streak > 0 && (
            <span
              className="font-mono text-xs font-medium"
              style={{ color: "var(--ink-green-deep)" }}
            >
              {streak}d clean
            </span>
          )}
        </div>
      )}

      {tracker.metric_type === "boolean" && !isAvoid && (
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() =>
              onLogValue(tracker.id, currentVal && currentVal >= 1 ? null : 1)
            }
            className="flex h-8 items-center gap-2 rounded border px-3 py-1.5 text-xs font-medium transition-colors"
            style={{
              backgroundColor:
                currentVal && currentVal >= 1
                  ? "var(--ink-green-deep)"
                  : "var(--paper-surface)",
              borderColor:
                currentVal && currentVal >= 1
                  ? "var(--ink-green-deep)"
                  : "var(--paper-rule-strong)",
              color:
                currentVal && currentVal >= 1
                  ? "var(--ink-on-semantic)"
                  : "var(--ink-primary)",
            }}
          >
            <Check className="h-3.5 w-3.5" />
            <span>
              {currentVal && currentVal >= 1 ? "Completed" : "Mark Done"}
            </span>
          </button>

          {typeof streak === "number" && streak > 0 && (
            <span
              className="font-mono text-xs"
              style={{ color: "var(--ink-green-deep)" }}
            >
              {streak}d streak
            </span>
          )}
        </div>
      )}

      {tracker.metric_type === "count" && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrement count"
                disabled={currentVal === null || currentVal <= 0}
                onClick={() => onIncrementValue(tracker.id, -1, 0)}
                className="flex h-7 w-7 items-center justify-center rounded border disabled:opacity-40"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--paper-rule-strong)",
                  color: "var(--ink-primary)",
                }}
              >
                <Minus className="h-3.5 w-3.5" />
              </button>

              <span
                className="font-mono text-sm font-medium"
                style={{ color: "var(--ink-primary)" }}
              >
                {currentVal ?? 0}
                {tracker.target_value !== null
                  ? ` / ${tracker.target_value}`
                  : ""}
                {tracker.unit ? ` ${tracker.unit}` : ""}
              </span>

              <button
                type="button"
                aria-label="Increment count"
                onClick={() => onIncrementValue(tracker.id, 1, 0)}
                className="flex h-7 w-7 items-center justify-center rounded border"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--paper-rule-strong)",
                  color: "var(--ink-primary)",
                }}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>

              {isAvoid && currentVal === null && (
                <button
                  type="button"
                  onClick={() => onLogValue(tracker.id, 0)}
                  className="rounded border px-2 py-1 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--paper-surface)",
                    borderColor: "var(--ink-green-deep)",
                    color: "var(--ink-green-deep)",
                  }}
                >
                  0 Clean
                </button>
              )}
            </div>
          </div>

          {tracker.target_value !== null &&
            (tracker.target_value > 0 || isLteTarget) && (
            <div
              className="h-1.5 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: "var(--paper-surface)" }}
            >
              <div
                className="h-full transition-all"
                style={{
                  width: `${
                    isLteTarget && currentVal === 0
                      ? 100
                      : tracker.target_value > 0
                        ? Math.min(
                            100,
                            ((currentVal ?? 0) / tracker.target_value) * 100
                          )
                        : (currentVal ?? 0) > 0
                          ? 100
                          : 0
                  }%`,
                  backgroundColor: isLteTarget
                    ? (currentVal ?? 0) <= tracker.target_value
                      ? "var(--ink-green-deep)"
                      : "var(--ink-red-deep)"
                    : (currentVal ?? 0) >= tracker.target_value
                      ? "var(--ink-green-deep)"
                      : "var(--ink-accent)",
                }}
              />
            </div>
          )}
        </div>
      )}

      {tracker.metric_type === "number" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              step="any"
              value={numberDraft}
              onChange={(e) => setNumberDraft(e.target.value)}
              onKeyDown={(e) => {
                handleEnterOnlyKeyDown(e, commitNumber);
              }}
              placeholder="—"
              aria-label={`${tracker.name} value`}
              className="w-24 rounded border px-2 py-1 font-mono text-sm focus:outline-none"
              style={{
                backgroundColor: "var(--paper-bg)",
                borderColor: numberDirty
                  ? "var(--ink-accent)"
                  : "var(--paper-rule-strong)",
                color: "var(--ink-primary)",
              }}
            />
            {tracker.unit && (
              <span
                className="font-mono text-xs"
                style={{ color: "var(--ink-secondary)" }}
              >
                {tracker.unit}
              </span>
            )}
            {numberDirty && (
              <span
                className="font-mono text-[10px]"
                style={{ color: "var(--ink-accent)" }}
              >
                Unsaved · press Enter
              </span>
            )}
          </div>

          <div
            className="flex flex-wrap items-center gap-2 font-mono text-[11px]"
            style={{ color: "var(--ink-muted)" }}
          >
            {rollingAvg !== null && rollingAvg !== undefined && (
              <span>
                7d avg: {rollingAvg.toFixed(1)}
                {tracker.unit ? ` ${tracker.unit}` : ""}
              </span>
            )}
            {currentVal !== null && tracker.target_value !== null && (
              <span>
                ({currentVal - tracker.target_value >= 0 ? "+" : ""}
                {(currentVal - tracker.target_value).toFixed(1)})
              </span>
            )}
          </div>
        </div>
      )}

      {tracker.metric_type === "time" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="time"
              value={timeDraft}
              onChange={(e) => setTimeDraft(e.target.value)}
              onKeyDown={(e) => {
                handleEnterOnlyKeyDown(e, commitTimeValue);
              }}
              aria-label={`${tracker.name} time`}
              className="rounded border px-2 py-1 font-mono text-xs focus:outline-none"
              style={{
                backgroundColor: "var(--paper-bg)",
                borderColor: timeDirty
                  ? "var(--ink-accent)"
                  : "var(--paper-rule-strong)",
                color: "var(--ink-primary)",
              }}
            />

            <button
              type="button"
              onClick={() => {
                const nowMins = getCurrentMinutesFromMidnight();
                setTimeDraft(formatMinutes(nowMins));
                void onLogValue(tracker.id, nowMins);
              }}
              className="flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--paper-rule-strong)",
                color: "var(--ink-accent)",
              }}
            >
              <Clock className="h-3 w-3" />
              Now
            </button>
            {timeDirty && (
              <span
                className="font-mono text-[10px]"
                style={{ color: "var(--ink-accent)" }}
              >
                Unsaved · press Enter
              </span>
            )}
          </div>

          {tracker.target_value !== null && (
            <span
              className="font-mono text-[11px]"
              style={{ color: "var(--ink-muted)" }}
            >
              Target {isLteTarget ? "<=" : ">="}{" "}
              {formatMinutes(tracker.target_value)}
            </span>
          )}
        </div>
      )}

      {tracker.metric_type === "duration" && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onIncrementValue(tracker.id, 30, 0)}
                className="rounded border px-2 py-1 font-mono text-xs"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--paper-rule-strong)",
                  color: "var(--ink-accent)",
                }}
              >
                +30m
              </button>
              <button
                type="button"
                onClick={() => onIncrementValue(tracker.id, 60, 0)}
                className="rounded border px-2 py-1 font-mono text-xs"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--paper-rule-strong)",
                  color: "var(--ink-accent)",
                }}
              >
                +60m
              </button>
              {isAvoid && currentVal === null && (
                <button
                  type="button"
                  onClick={() => onLogValue(tracker.id, 0)}
                  className="rounded border px-2 py-1 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--paper-surface)",
                    borderColor: "var(--ink-green-deep)",
                    color: "var(--ink-green-deep)",
                  }}
                >
                  0 Clean
                </button>
              )}
              <input
                type="number"
                min={0}
                value={durationDraft}
                onChange={(e) => setDurationDraft(e.target.value)}
                onKeyDown={(e) => {
                  handleEnterOnlyKeyDown(e, commitDuration);
                }}
                placeholder="0"
                aria-label={`${tracker.name} minutes`}
                className="w-16 rounded border px-2 py-1 font-mono text-xs focus:outline-none"
                style={{
                  backgroundColor: "var(--paper-bg)",
                  borderColor: durationDirty
                    ? "var(--ink-accent)"
                    : "var(--paper-rule)",
                  color: "var(--ink-primary)",
                }}
              />
              <span
                className="font-mono text-[11px]"
                style={{ color: "var(--ink-muted)" }}
              >
                min
              </span>
              {durationDirty && (
                <span
                  className="font-mono text-[10px]"
                  style={{ color: "var(--ink-accent)" }}
                >
                  Unsaved · press Enter
                </span>
              )}
            </div>

            <span
              className="font-mono text-xs font-medium"
              style={{ color: "var(--ink-primary)" }}
            >
              {currentVal !== null ? formatDuration(currentVal) : "0m"}
              {tracker.target_value !== null
                ? ` / ${formatDuration(tracker.target_value)}`
                : ""}
            </span>
          </div>
        </div>
      )}

      {tracker.metric_type === "stack" && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {(config.stackItems ?? []).map((item) => (
              <button
                key={item.key}
                type="button"
                title={item.label}
                onClick={() => {
                  void onLogStackChip(tracker.id, item.key);
                }}
                className="rounded border px-2 py-1 text-xs font-medium transition-colors hover:opacity-85"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--paper-rule-strong)",
                  color: "var(--ink-primary)",
                }}
              >
                + {item.key}
                {item.label !== item.key ? ` (${item.label})` : ""}
              </button>
            ))}
          </div>

          {stackEvents.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {stackEvents.map((ev) => {
                const isEditingThis = editingEventId === ev.id;
                return (
                  <span
                    key={ev.id}
                    className="inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px]"
                    style={{
                      backgroundColor: "var(--paper-bg)",
                      borderColor: "var(--paper-rule)",
                      color: "var(--ink-secondary)",
                    }}
                  >
                    <span>{ev.item_key} ·</span>
                    {isEditingThis ? (
                      <input
                        type="time"
                        autoFocus
                        value={editingEventTime}
                        onChange={(e) => {
                          setEditingEventTime(e.target.value);
                          setEditingEventInvalid(false);
                        }}
                        onKeyDown={(e) => {
                          handleEnterOnlyKeyDown(
                            e,
                            () => {
                              void onEditStackEventTime(
                                ev.id,
                                editingEventTime
                              ).then((ok) => {
                                if (ok) setEditingEventId(null);
                                else setEditingEventInvalid(true);
                              });
                            },
                            () => setEditingEventId(null)
                          );
                        }}
                        title={editingEventInvalid ? "Enter a valid time" : undefined}
                        aria-invalid={editingEventInvalid}
                        className="rounded border bg-transparent font-mono text-[11px] focus:outline-none"
                        style={{
                          borderColor: editingEventInvalid
                            ? "var(--ink-red-deep)"
                            : "transparent",
                        }}
                      />
                    ) : (
                      <button
                        type="button"
                        title="Click to edit timestamp"
                        onClick={() => {
                          setEditingEventId(ev.id);
                          setEditingEventInvalid(false);
                          setEditingEventTime(formatMinutes(ev.logged_at));
                        }}
                        className="hover:underline"
                        style={{ color: "var(--ink-accent)" }}
                      >
                        {formatMinutes(ev.logged_at)}
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove ${ev.item_key} log`}
                      onClick={() => {
                        void onRemoveStackEvent(ev.id);
                      }}
                      className="ml-0.5 hover:opacity-75"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Per-Day Observation Note */}
      {noteOpen && (
        <div className="mt-2.5 border-t pt-2" style={{ borderColor: "var(--paper-rule)" }}>
          <div className="mb-1 flex items-center justify-between">
            <span
              className="font-mono text-[11px] font-semibold tracking-wide uppercase"
              style={{ color: "var(--ink-secondary)" }}
            >
              Observation Note
            </span>
            {noteDirty && (
              <span
                className="font-mono text-[11px]"
                style={{ color: "var(--ink-accent)" }}
              >
                Unsaved · press Enter
              </span>
            )}
          </div>
          <AutoGrowTextarea
            rows={1}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            onEnterSave={commitNote}
            placeholder="Daily observation note… (Enter to save)"
            aria-label={`${tracker.name} observation note`}
            className="w-full rounded border px-2.5 py-1.5 text-sm focus:outline-none"
            style={{
              backgroundColor: "var(--paper-bg)",
              borderColor: noteDirty
                ? "var(--ink-accent)"
                : "var(--paper-rule-strong)",
              color: "var(--ink-primary)",
            }}
          />
        </div>
      )}
    </article>
  );
}

export function TodayHabitsPane({
  selectedDate,
  onOpenSheet,
  onOpenGraph,
  showMotif = true,
}: TodayHabitsPaneProps) {
  const {
    activeTrackers,
    archivedTrackers,
    logsByTrackerId,
    stackEventsByTrackerId,
    rollingAverages,
    streaks,
    sparklines,
    loading,
    error,
    saveTracker,
    setTrackerArchived,
    deleteTracker,
    logValue,
    incrementValue,
    logNote,
    logStackChip,
    editStackEventTime,
    removeStackEvent,
  } = useHabits(selectedDate);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTracker, setEditingTracker] = useState<Tracker | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetTrackerId, setSheetTrackerId] = useState<string | null>(null);

  function openSheet(trackerId?: string) {
    setSheetTrackerId(trackerId ?? activeTrackers[0]?.id ?? null);
    setSheetOpen(true);
    onOpenSheet?.(trackerId);
  }

  return (
    <aside
      className="h-fit rounded-lg border p-5"
      style={{
        backgroundColor: "var(--paper-surface)",
        borderColor: "var(--paper-rule)",
      }}
    >
      <div
        className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b pb-3"
        style={{ borderColor: "var(--paper-rule)" }}
      >
        <h2
          className="font-serif text-xl font-semibold"
          style={{ color: "var(--ink-primary)" }}
        >
          Today&apos;s Habits &amp; Trackers
        </h2>

        <div className="flex items-center gap-1.5">
          {activeTrackers.length > 0 && (
            <button
              type="button"
              onClick={() => openSheet(activeTrackers[0]?.id)}
              className="flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium transition-opacity hover:opacity-90"
              style={{
                backgroundColor: "var(--btn-secondary-bg)",
                borderColor: "var(--btn-secondary-border)",
                color: "var(--btn-secondary-fg)",
              }}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>Paper Sheet</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setEditingTracker(null);
              setModalOpen(true);
            }}
            className="flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--btn-primary-bg)",
              borderColor: "var(--btn-primary-border)",
              color: "var(--btn-primary-fg)",
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Tracker</span>
          </button>
        </div>
      </div>

      {error && (
        <p className="mb-3 text-xs" style={{ color: "var(--ink-red-deep)" }}>
          {error}
        </p>
      )}

      {loading ? (
        <p className="py-4 text-xs" style={{ color: "var(--ink-muted)" }}>
          Loading habits &amp; trackers…
        </p>
      ) : activeTrackers.length === 0 ? (
        <div
          className="rounded border border-dashed p-6 text-center"
          style={{
            backgroundColor: "var(--paper-elevated)",
            borderColor: "var(--paper-rule-strong)",
          }}
        >
          {showMotif && <EndpaperEmblem className="mb-3" />}
          <p className="text-sm" style={{ color: "var(--ink-secondary)" }}>
            No habits or supplements configured yet.
          </p>
          <p className="mt-1 text-xs" style={{ color: "var(--ink-muted)" }}>
            Click <strong>New Tracker</strong> to pick from starter templates
            (including habits &amp; addictions to avoid) or create a custom
            metric.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {activeTrackers.map((tracker) => (
            <TrackerCard
              key={`${tracker.id}:${selectedDate}`}
              tracker={tracker}
              selectedDate={selectedDate}
              log={logsByTrackerId.get(tracker.id)}
              stackEvents={stackEventsByTrackerId.get(tracker.id) ?? []}
              rollingAvg={rollingAverages[tracker.id]}
              streak={streaks[tracker.id]}
              sparkline={sparklines[tracker.id]}
              onLogValue={logValue}
              onIncrementValue={incrementValue}
              onLogNote={logNote}
              onLogStackChip={logStackChip}
              onEditStackEventTime={editStackEventTime}
              onRemoveStackEvent={removeStackEvent}
              onEditTracker={(t) => {
                setEditingTracker(t);
                setModalOpen(true);
              }}
              onArchiveTracker={(id) => setTrackerArchived(id, true)}
              onOpenSheet={(tid) => openSheet(tid)}
              onOpenGraph={onOpenGraph}
            />
          ))}
        </div>
      )}

      <TrackerModal
        open={modalOpen}
        editingTracker={editingTracker}
        archivedTrackers={archivedTrackers}
        onClose={() => setModalOpen(false)}
        onSave={saveTracker}
        onRestoreArchived={(id) => setTrackerArchived(id, false)}
        onDelete={deleteTracker}
      />

      <TrackerSheetModal
        open={sheetOpen}
        trackers={activeTrackers}
        initialTrackerId={sheetTrackerId}
        anchorDate={selectedDate}
        onClose={() => setSheetOpen(false)}
      />
    </aside>
  );
}
