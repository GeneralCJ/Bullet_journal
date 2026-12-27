import { useEffect, useState } from "react";
import { Plus, RotateCcw, Trash2, X } from "lucide-react";
import type { CreateTrackerInput } from "../../db/repositories/trackersRepo";
import type {
  HabitPolarity,
  MetricType,
  Tracker,
  TrackerStackItem,
} from "../../db/types";
import { formatMinutes } from "../../shared/timeParser";
import {
  AVOID_STARTER_TEMPLATES,
  getTrackerPolarity,
  parseHHMMToMinutes,
  parseTrackerConfig,
  TRACKER_STARTER_TEMPLATES,
  type TrackerTemplate,
} from "../../shared/trackerUtils";

interface TrackerModalProps {
  open: boolean;
  editingTracker: Tracker | null;
  archivedTrackers: Tracker[];
  onClose: () => void;
  onSave: (editingId: string | null, input: CreateTrackerInput) => Promise<void>;
  onRestoreArchived: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const METRIC_TYPES: Array<{ value: MetricType; label: string }> = [
  { value: "boolean", label: "Boolean (Done / Not Done)" },
  { value: "count", label: "Count (e.g. 2x / day)" },
  { value: "number", label: "Number (e.g. Weight)" },
  { value: "time", label: "Time of Day (HH:MM)" },
  { value: "duration", label: "Duration (Minutes / Hours)" },
  { value: "stack", label: "Stack (Supplements / Skincare)" },
];

export function TrackerModal({
  open,
  editingTracker,
  archivedTrackers,
  onClose,
  onSave,
  onRestoreArchived,
  onDelete,
}: TrackerModalProps) {
  const [name, setName] = useState("");
  const [habitPolarity, setHabitPolarity] = useState<HabitPolarity>("build");
  const [metricType, setMetricType] = useState<MetricType>("boolean");
  const [targetInput, setTargetInput] = useState("");
  const [targetDirection, setTargetDirection] = useState<"gte" | "lte">("gte");
  const [unit, setUnit] = useState("");
  const [isEveningRollover, setIsEveningRollover] = useState(false);
  const [countdownDate, setCountdownDate] = useState("");
  const [countdownLabel, setCountdownLabel] = useState("");
  const [showInWidget, setShowInWidget] = useState(true);
  const [stackItems, setStackItems] = useState<TrackerStackItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmingDelete(false);
    if (editingTracker) {
      const cfg = parseTrackerConfig(editingTracker.config_json);
      const polarity = getTrackerPolarity(cfg);
      setName(editingTracker.name);
      setHabitPolarity(polarity);
      setMetricType(editingTracker.metric_type);
      if (editingTracker.target_value !== null) {
        setTargetInput(
          editingTracker.metric_type === "time"
            ? formatMinutes(editingTracker.target_value)
            : String(editingTracker.target_value)
        );
      } else {
        setTargetInput("");
      }
      setTargetDirection(
        cfg.targetDirection ?? (polarity === "avoid" ? "lte" : "gte")
      );
      setUnit(editingTracker.unit);
      setIsEveningRollover(Boolean(cfg.isEveningRollover));
      setCountdownDate(cfg.countdownDate ?? "");
      setCountdownLabel(cfg.countdownLabel ?? "");
      setShowInWidget(editingTracker.show_in_widget === 1);
      setStackItems(cfg.stackItems ?? []);
    } else {
      setName("");
      setHabitPolarity("build");
      setMetricType("boolean");
      setTargetInput("");
      setTargetDirection("gte");
      setUnit("");
      setIsEveningRollover(false);
      setCountdownDate("");
      setCountdownLabel("");
      setShowInWidget(true);
      setStackItems([]);
    }
  }, [open, editingTracker]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function applyTemplate(tpl: TrackerTemplate) {
    setName(tpl.name);
    setHabitPolarity(getTrackerPolarity(tpl.config));
    setMetricType(tpl.metricType);
    if (tpl.targetValue !== null) {
      setTargetInput(
        tpl.metricType === "time"
          ? formatMinutes(tpl.targetValue)
          : String(tpl.targetValue)
      );
    } else {
      setTargetInput("");
    }
    setTargetDirection(tpl.config.targetDirection ?? "gte");
    setUnit(tpl.unit);
    setIsEveningRollover(Boolean(tpl.config.isEveningRollover));
    setShowInWidget(tpl.showInWidget);
    setStackItems(tpl.config.stackItems ?? []);
  }

  function addStackRow() {
    setStackItems((prev) => [
      ...prev,
      { key: "", label: "", cadence: "daily" },
    ]);
  }

  function updateStackRow(
    idx: number,
    patch: Partial<TrackerStackItem>
  ) {
    setStackItems((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  }

  function removeStackRow(idx: number) {
    setStackItems((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Tracker name is required.");
      return;
    }

    let targetValue: number | null = null;
    if (targetInput.trim() && metricType !== "boolean" && metricType !== "stack") {
      if (metricType === "time") {
        const mins = parseHHMMToMinutes(targetInput.trim());
        if (mins === null) {
          setError("Target time must be HH:MM (e.g. 06:30).");
          return;
        }
        targetValue = mins;
      } else {
        const parsed = Number(targetInput.trim());
        if (!Number.isFinite(parsed)) {
          setError("Target value must be a valid number.");
          return;
        }
        targetValue = parsed;
      }
    }

    const cleanStackItems =
      metricType === "stack"
        ? stackItems
            .map((item) => ({
              key: item.key.trim(),
              label: item.label.trim() || item.key.trim(),
              cadence: item.cadence,
            }))
            .filter((item) => item.key.length > 0)
        : undefined;

    if (metricType === "stack" && (!cleanStackItems || cleanStackItems.length === 0)) {
      setError("Add at least one stack item with a short key.");
      return;
    }

    if (cleanStackItems) {
      const seen = new Set<string>();
      for (const item of cleanStackItems) {
        const k = item.key.toLowerCase();
        if (seen.has(k)) {
          setError(`Stack item key "${item.key}" is used more than once (keys are case-insensitive).`);
          return;
        }
        seen.add(k);
      }
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(editingTracker?.id ?? null, {
        name: trimmedName,
        metricType,
        targetValue,
        unit,
        showInWidget,
        config: {
          habitPolarity,
          targetDirection,
          ...(metricType === "time" ? { isEveningRollover } : {}),
          countdownDate: countdownDate.trim() ? countdownDate.trim() : null,
          ...(countdownLabel.trim()
            ? { countdownLabel: countdownLabel.trim() }
            : {}),
          ...(cleanStackItems ? { stackItems: cleanStackItems } : {}),
        },
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message.includes("UNIQUE")
          ? `A tracker named "${trimmedName}" already exists.`
          : "Could not save tracker."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editingTracker ? "Edit Tracker" : "New Habit / Tracker"}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border p-5 shadow-lg"
        style={{
          backgroundColor: "var(--paper-elevated)",
          borderColor: "var(--paper-rule-strong)",
        }}
      >
        <div
          className="mb-4 flex items-center justify-between border-b pb-3"
          style={{ borderColor: "var(--paper-rule)" }}
        >
          <h2
            className="font-serif text-xl font-semibold"
            style={{ color: "var(--ink-primary)" }}
          >
            {editingTracker ? "Edit Tracker" : "New Habit, Metric or Stack"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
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

        {!editingTracker && (
          <div className="mb-4 space-y-2.5">
            <div>
              <p
                className="mb-1.5 text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--ink-muted)" }}
              >
                Build Habits &amp; Metrics
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TRACKER_STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="rounded border px-2 py-1 text-xs transition-colors hover:opacity-85"
                    style={{
                      backgroundColor: "var(--paper-surface)",
                      borderColor: "var(--paper-rule-strong)",
                      color: "var(--ink-primary)",
                    }}
                  >
                    {tpl.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p
                className="mb-1.5 text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--ink-red-deep)" }}
              >
                Addictions &amp; Habits to Avoid
              </p>
              <div className="flex flex-wrap gap-1.5">
                {AVOID_STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.name}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="rounded border px-2 py-1 text-xs transition-colors hover:opacity-85"
                    style={{
                      backgroundColor: "var(--paper-surface)",
                      borderColor: "var(--ink-red-deep)",
                      color: "var(--ink-primary)",
                    }}
                  >
                    {tpl.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
          <div>
            <span
              className="mb-1 block text-xs font-medium"
              style={{ color: "var(--ink-secondary)" }}
            >
              Habit Goal
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={habitPolarity === "build"}
                onClick={() => {
                  // time/number goals can legitimately be "at most" for build habits (wake-up, weight).
                  if (
                    habitPolarity === "avoid" &&
                    metricType !== "time" &&
                    metricType !== "number"
                  ) {
                    setTargetDirection("gte");
                  }
                  setHabitPolarity("build");
                }}
                className="rounded border px-3 py-1.5 text-xs font-medium transition-colors"
                style={{
                  backgroundColor:
                    habitPolarity === "build"
                      ? "var(--btn-primary-bg)"
                      : "var(--paper-surface)",
                  borderColor:
                    habitPolarity === "build"
                      ? "var(--btn-primary-border)"
                      : "var(--paper-rule-strong)",
                  color:
                    habitPolarity === "build"
                      ? "var(--btn-primary-fg)"
                      : "var(--ink-secondary)",
                }}
              >
                Build Habit (Do it)
              </button>
              <button
                type="button"
                aria-pressed={habitPolarity === "avoid"}
                onClick={() => {
                  setHabitPolarity("avoid");
                  setTargetDirection("lte");
                  if (metricType === "stack") {
                    setMetricType("boolean");
                  }
                }}
                className="rounded border px-3 py-1.5 text-xs font-medium transition-colors"
                style={{
                  backgroundColor:
                    habitPolarity === "avoid"
                      ? "var(--paper-surface)"
                      : "var(--paper-elevated)",
                  borderColor:
                    habitPolarity === "avoid"
                      ? "var(--ink-red-deep)"
                      : "var(--paper-rule-strong)",
                  color:
                    habitPolarity === "avoid"
                      ? "var(--ink-red-deep)"
                      : "var(--ink-secondary)",
                }}
              >
                Avoid / Quit (Do not do)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                className="mb-1 block text-xs font-medium"
                style={{ color: "var(--ink-secondary)" }}
              >
                Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  habitPolarity === "avoid"
                    ? "e.g. Alcohol-Free, No Smoking, No Sugar"
                    : "e.g. Weight, Minoxidil, Supplements"
                }
                className="w-full rounded border px-3 py-1.5 text-sm focus:outline-none"
                style={{
                  backgroundColor: "var(--paper-bg)",
                  borderColor: "var(--paper-rule-strong)",
                  color: "var(--ink-primary)",
                }}
              />
            </div>

            <div>
              <label
                className="mb-1 block text-xs font-medium"
                style={{ color: "var(--ink-secondary)" }}
              >
                Metric Type
              </label>
              <select
                value={metricType}
                onChange={(e) => setMetricType(e.target.value as MetricType)}
                className="w-full rounded border px-2.5 py-1.5 text-sm focus:outline-none"
                style={{
                  backgroundColor: "var(--paper-bg)",
                  borderColor: "var(--paper-rule-strong)",
                  color: "var(--ink-primary)",
                }}
              >
                {METRIC_TYPES.filter(
                  (mt) => habitPolarity !== "avoid" || mt.value !== "stack"
                ).map((mt) => (
                  <option key={mt.value} value={mt.value}>
                    {habitPolarity === "avoid" && mt.value === "boolean"
                      ? "Abstinence (Stayed Clean / Slipped)"
                      : mt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {metricType !== "boolean" && metricType !== "stack" && (
            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    className="mb-1 block text-xs font-medium"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    {metricType === "time" ? "Target (HH:MM)" : "Target Value"}
                  </label>
                  <input
                    type="text"
                    value={targetInput}
                    onChange={(e) => setTargetInput(e.target.value)}
                    placeholder={metricType === "time" ? "06:30" : "e.g. 240"}
                    className="w-full rounded border px-3 py-1.5 font-mono text-sm focus:outline-none"
                    style={{
                      backgroundColor: "var(--paper-bg)",
                      borderColor: "var(--paper-rule-strong)",
                      color: "var(--ink-primary)",
                    }}
                  />
                </div>

                <div>
                  <label
                    className="mb-1 block text-xs font-medium"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    Goal Rule
                  </label>
                  <select
                    value={targetDirection}
                    onChange={(e) =>
                      setTargetDirection(e.target.value as "gte" | "lte")
                    }
                    className="w-full rounded border px-2.5 py-1.5 text-sm focus:outline-none"
                    style={{
                      backgroundColor: "var(--paper-bg)",
                      borderColor: "var(--paper-rule-strong)",
                      color: "var(--ink-primary)",
                    }}
                  >
                    <option value="gte">At least (&gt;=) — more is good</option>
                    <option value="lte">At most (&lt;=) — less / earlier</option>
                  </select>
                </div>

                <div>
                  <label
                    className="mb-1 block text-xs font-medium"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    Unit
                  </label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="kg, doses, min"
                    className="w-full rounded border px-3 py-1.5 text-sm focus:outline-none"
                    style={{
                      backgroundColor: "var(--paper-bg)",
                      borderColor: "var(--paper-rule-strong)",
                      color: "var(--ink-primary)",
                    }}
                  />
                </div>
              </div>

              <p
                className="rounded border px-2.5 py-1.5 text-[11px] leading-relaxed"
                style={{
                  backgroundColor: "var(--paper-surface)",
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-secondary)",
                }}
              >
                {targetDirection === "gte" ? (
                  <>
                    <strong>At least (&gt;=):</strong> Success when you reach{" "}
                    <strong>this value or more</strong> (e.g., Study &gt;= 240
                    min, Minoxidil &gt;= 2 doses).
                  </>
                ) : (
                  <>
                    <strong>At most (&lt;=):</strong> Success when you stay at{" "}
                    <strong>this value or less / earlier</strong> (e.g., Wake-up
                    &lt;= 06:30, Weight &lt;= 72 kg).
                  </>
                )}
              </p>
            </div>
          )}

          {metricType === "time" && (
            <label
              className="flex items-center gap-2 text-xs"
              style={{ color: "var(--ink-secondary)" }}
            >
              <input
                type="checkbox"
                checked={isEveningRollover}
                onChange={(e) => setIsEveningRollover(e.target.checked)}
              />
              <span>
                Evening rollover (for sleep-time logs crossing midnight
                00:00–03:59)
              </span>
            </label>
          )}

          {metricType === "stack" && (
            <div
              className="rounded border p-3"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--paper-rule)",
              }}
            >
              <div className="mb-2 flex items-center justify-between">
                <span
                  className="text-xs font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  Stack Items (Supplements / Skincare Codes)
                </span>
                <button
                  type="button"
                  onClick={addStackRow}
                  className="flex items-center gap-1 rounded border px-2 py-0.5 text-xs"
                  style={{
                    backgroundColor: "var(--paper-elevated)",
                    borderColor: "var(--paper-rule-strong)",
                    color: "var(--ink-accent)",
                  }}
                >
                  <Plus className="h-3 w-3" />
                  Add Item
                </button>
              </div>

              <div className="space-y-2">
                {stackItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-[72px_1fr_92px_28px] items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={item.key}
                      onChange={(e) =>
                        updateStackRow(idx, { key: e.target.value })
                      }
                      placeholder="Key (S)"
                      className="rounded border px-2 py-1 font-mono text-xs focus:outline-none"
                      style={{
                        backgroundColor: "var(--paper-elevated)",
                        borderColor: "var(--paper-rule)",
                        color: "var(--ink-primary)",
                      }}
                    />
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) =>
                        updateStackRow(idx, { label: e.target.value })
                      }
                      placeholder="Label (Sunscreen)"
                      className="rounded border px-2 py-1 text-xs focus:outline-none"
                      style={{
                        backgroundColor: "var(--paper-elevated)",
                        borderColor: "var(--paper-rule)",
                        color: "var(--ink-primary)",
                      }}
                    />
                    <select
                      value={item.cadence}
                      onChange={(e) =>
                        updateStackRow(idx, {
                          cadence: e.target.value as "daily" | "periodic",
                        })
                      }
                      className="rounded border px-1.5 py-1 text-xs focus:outline-none"
                      style={{
                        backgroundColor: "var(--paper-elevated)",
                        borderColor: "var(--paper-rule)",
                        color: "var(--ink-secondary)",
                      }}
                    >
                      <option value="daily">Daily</option>
                      <option value="periodic">Periodic</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeStackRow(idx)}
                      aria-label="Remove stack item"
                      className="flex h-6 w-6 items-center justify-center rounded"
                      style={{ color: "var(--ink-red-deep)" }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Countdown & Widget Settings */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                className="mb-1 block text-xs font-medium"
                style={{ color: "var(--ink-secondary)" }}
              >
                Optional Countdown Target Date
              </label>
              <input
                type="date"
                value={countdownDate}
                onChange={(e) => setCountdownDate(e.target.value)}
                className="w-full rounded border px-2.5 py-1.5 font-mono text-xs focus:outline-none"
                style={{
                  backgroundColor: "var(--paper-bg)",
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-primary)",
                }}
              />
            </div>

            <div>
              <label
                className="mb-1 block text-xs font-medium"
                style={{ color: "var(--ink-secondary)" }}
              >
                Countdown Label (Optional)
              </label>
              <input
                type="text"
                value={countdownLabel}
                onChange={(e) => setCountdownLabel(e.target.value)}
                placeholder="e.g. Exam, 120d protocol"
                className="w-full rounded border px-3 py-1.5 text-xs focus:outline-none"
                style={{
                  backgroundColor: "var(--paper-bg)",
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-primary)",
                }}
              />
            </div>
          </div>

          <label
            className="flex items-center gap-2 text-xs"
            style={{ color: "var(--ink-secondary)" }}
          >
            <input
              type="checkbox"
              checked={showInWidget}
              onChange={(e) => setShowInWidget(e.target.checked)}
            />
            <span>Show in Desktop Mini-Widget</span>
          </label>

          {editingTracker && metricType !== editingTracker.metric_type && (
            <p
              className="rounded border px-2.5 py-1.5 text-[11px] leading-relaxed"
              style={{
                backgroundColor: "var(--paper-surface)",
                borderColor: "var(--ink-red-soft)",
                color: "var(--ink-secondary)",
              }}
            >
              Changing the metric type from <strong>{editingTracker.metric_type}</strong>{" "}
              to <strong>{metricType}</strong>: existing logs keep their raw
              stored values and may display differently.
            </p>
          )}

          {error && (
            <p className="text-xs" style={{ color: "var(--ink-red-deep)" }}>
              {error}
            </p>
          )}

          <div className="flex items-center justify-between pt-2">
            {editingTracker ? (
              confirmingDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await onDelete(editingTracker.id);
                      onClose();
                    }}
                    className="flex items-center gap-1 rounded border px-2.5 py-1.5 text-xs font-medium"
                    style={{
                      backgroundColor: "var(--ink-red-deep)",
                      borderColor: "var(--ink-red-deep)",
                      color: "var(--ink-on-semantic)",
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="rounded border px-2.5 py-1.5 text-xs"
                    style={{
                      borderColor: "var(--paper-rule)",
                      color: "var(--ink-secondary)",
                    }}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="flex items-center gap-1 rounded border px-2.5 py-1.5 text-xs"
                  style={{
                    borderColor: "var(--ink-red-deep)",
                    color: "var(--ink-red-deep)",
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded border px-3 py-1.5 text-xs"
                style={{
                  borderColor: "var(--paper-rule)",
                  color: "var(--ink-secondary)",
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded border px-4 py-1.5 text-xs font-medium transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: "var(--btn-primary-bg)",
                  borderColor: "var(--btn-primary-border)",
                  color: "var(--btn-primary-fg)",
                }}
              >
                {saving
                  ? "Saving…"
                  : editingTracker
                    ? "Save Changes"
                    : "Create Tracker"}
              </button>
            </div>
          </div>
        </form>

        {!editingTracker && archivedTrackers.length > 0 && (
          <div
            className="mt-5 border-t pt-3"
            style={{ borderColor: "var(--paper-rule)" }}
          >
            <p
              className="mb-2 text-[11px] font-semibold tracking-wider uppercase"
              style={{ color: "var(--ink-muted)" }}
            >
              Archived Trackers
            </p>
            <ul className="space-y-1.5">
              {archivedTrackers.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between text-xs"
                  style={{ color: "var(--ink-muted)" }}
                >
                  <span>{t.name}</span>
                  <button
                    type="button"
                    onClick={() => onRestoreArchived(t.id)}
                    className="flex items-center gap-1 rounded border px-2 py-0.5 text-[11px]"
                    style={{
                      borderColor: "var(--paper-rule)",
                      color: "var(--ink-accent)",
                    }}
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
