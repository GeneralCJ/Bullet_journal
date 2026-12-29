export type WidgetDockPosition =
  | "left"
  | "right"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "custom";

export interface CustomWidgetPos {
  x: number;
  y: number;
  width?: number;
  height?: number;
}

export interface WorkAreaRect {
  x: number;
  y: number;
  width: number;
  height: number;
  scaleFactor: number;
}

export interface ComputedWidgetPlacement {
  x: number;
  y: number;
  width: number;
  height: number;
}

const VALID_DOCK_POSITIONS = new Set<string>([
  "left",
  "right",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
  "custom",
]);

const WIDGET_MARGIN_LOGICAL = 12;
const DEFAULT_WIDGET_WIDTH_LOGICAL = 360;
const MIN_WIDGET_WIDTH_LOGICAL = 300;
const DEFAULT_CORNER_HEIGHT_LOGICAL = 540;
const MIN_WIDGET_HEIGHT_LOGICAL = 380;

export const COMPACT_FOCUS_WIDTH_LOGICAL = 260;
export const COMPACT_FOCUS_HEIGHT_LOGICAL = 74;

/** Slim strip shown only while a focus session is active (and not manually expanded). */
export function shouldAutoCompactWidget(
  phase: "focus" | "break",
  status: "idle" | "running" | "paused",
  manuallyExpanded: boolean
): boolean {
  return phase === "focus" && status !== "idle" && !manuallyExpanded;
}

export function computeCompactFocusPlacement(
  dock: WidgetDockPosition,
  workArea: WorkAreaRect,
  customPos?: CustomWidgetPos | null
): ComputedWidgetPlacement {
  const scale = workArea.scaleFactor > 0 ? workArea.scaleFactor : 1;
  const areaX = Math.round(workArea.x);
  const areaY = Math.round(workArea.y);
  const areaW = Math.round(workArea.width);
  const areaH = Math.round(workArea.height);
  const width = Math.min(areaW, Math.round(COMPACT_FOCUS_WIDTH_LOGICAL * scale));
  const height = Math.min(areaH, Math.round(COMPACT_FOCUS_HEIGHT_LOGICAL * scale));
  const margin = Math.round(WIDGET_MARGIN_LOGICAL * scale);

  const left = areaX + margin;
  const right = areaX + areaW - width - margin;
  const top = areaY + margin;
  const bottom = areaY + areaH - height - margin;

  switch (dock) {
    case "left":
    case "top-left":
      return { x: left, y: top, width, height };
    case "right":
    case "top-right":
      return { x: right, y: top, width, height };
    case "bottom-left":
      return { x: left, y: bottom, width, height };
    case "bottom-right":
      return { x: right, y: bottom, width, height };
    case "custom": {
      if (!customPos) return computeCompactFocusPlacement("left", workArea, null);
      const maxX = areaX + Math.max(0, areaW - width);
      const maxY = areaY + Math.max(0, areaH - height);
      return {
        x: Math.min(maxX, Math.max(areaX, Math.round(customPos.x))),
        y: Math.min(maxY, Math.max(areaY, Math.round(customPos.y))),
        width,
        height,
      };
    }
  }
}

export function normalizeDockPosition(
  raw: string | null | undefined
): WidgetDockPosition {
  if (raw && VALID_DOCK_POSITIONS.has(raw)) {
    return raw as WidgetDockPosition;
  }
  return "left";
}

export function parseSavedCustomPos(
  raw: string | null | undefined
): CustomWidgetPos | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as { x?: unknown }).x === "number" &&
      Number.isFinite((parsed as { x: number }).x) &&
      typeof (parsed as { y?: unknown }).y === "number" &&
      Number.isFinite((parsed as { y: number }).y)
    ) {
      const obj = parsed as {
        x: number;
        y: number;
        width?: unknown;
        height?: unknown;
      };
      const result: CustomWidgetPos = {
        x: Math.round(obj.x),
        y: Math.round(obj.y),
      };
      if (
        typeof obj.width === "number" &&
        Number.isFinite(obj.width) &&
        obj.width > 0
      ) {
        result.width = Math.round(obj.width);
      }
      if (
        typeof obj.height === "number" &&
        Number.isFinite(obj.height) &&
        obj.height > 0
      ) {
        result.height = Math.round(obj.height);
      }
      return result;
    }
    return null;
  } catch {
    return null;
  }
}

export function selectTargetMonitorRect(
  monitors: ReadonlyArray<WorkAreaRect>,
  fallback: WorkAreaRect | null,
  point?: { x: number; y: number } | null
): WorkAreaRect | null {
  if (point && monitors.length > 0) {
    const probeX = point.x + 20;
    const probeY = point.y + 20;
    const match = monitors.find(
      (m) =>
        probeX >= m.x &&
        probeX < m.x + m.width &&
        probeY >= m.y &&
        probeY < m.y + m.height
    );
    if (match) return match;

    const exactMatch = monitors.find(
      (m) =>
        point.x >= m.x &&
        point.x < m.x + m.width &&
        point.y >= m.y &&
        point.y < m.y + m.height
    );
    if (exactMatch) return exactMatch;
  }
  return fallback ?? monitors[0] ?? null;
}

/**
 * Computes physical screen coordinates and physical pixel dimensions for a
 * monitor's workArea so mixed-DPI multi-monitor placement stays exact.
 */
export function computeWidgetPlacement(
  dock: WidgetDockPosition,
  workArea: WorkAreaRect,
  customPos?: CustomWidgetPos | null
): ComputedWidgetPlacement {
  const scale = workArea.scaleFactor > 0 ? workArea.scaleFactor : 1;
  const areaX = Math.round(workArea.x);
  const areaY = Math.round(workArea.y);
  const areaW = Math.round(workArea.width);
  const areaH = Math.round(workArea.height);

  const margin = Math.round(WIDGET_MARGIN_LOGICAL * scale);
  const minW = Math.round(MIN_WIDGET_WIDTH_LOGICAL * scale);
  const minH = Math.round(MIN_WIDGET_HEIGHT_LOGICAL * scale);
  const defaultW = Math.round(DEFAULT_WIDGET_WIDTH_LOGICAL * scale);
  const defaultCornerH = Math.round(DEFAULT_CORNER_HEIGHT_LOGICAL * scale);

  const width = Math.min(defaultW, Math.max(minW, areaW - margin * 2));
  const fullHeight = Math.max(minH, areaH - margin * 2);
  const cornerHeight = Math.min(defaultCornerH, fullHeight);

  switch (dock) {
    case "left":
      return {
        x: areaX + margin,
        y: areaY + margin,
        width,
        height: fullHeight,
      };
    case "right":
      return {
        x: areaX + areaW - width - margin,
        y: areaY + margin,
        width,
        height: fullHeight,
      };
    case "top-left":
      return {
        x: areaX + margin,
        y: areaY + margin,
        width,
        height: cornerHeight,
      };
    case "top-right":
      return {
        x: areaX + areaW - width - margin,
        y: areaY + margin,
        width,
        height: cornerHeight,
      };
    case "bottom-left":
      return {
        x: areaX + margin,
        y: areaY + areaH - cornerHeight - margin,
        width,
        height: cornerHeight,
      };
    case "bottom-right":
      return {
        x: areaX + areaW - width - margin,
        y: areaY + areaH - cornerHeight - margin,
        width,
        height: cornerHeight,
      };
    case "custom": {
      if (!customPos) {
        return computeWidgetPlacement("left", workArea, null);
      }
      const savedW = customPos.width
        ? Math.min(areaW, Math.max(minW, Math.round(customPos.width)))
        : width;
      const savedH = customPos.height
        ? Math.min(areaH, Math.max(minH, Math.round(customPos.height)))
        : cornerHeight;
      const maxX = areaX + Math.max(0, areaW - savedW);
      const maxY = areaY + Math.max(0, areaH - savedH);
      return {
        x: Math.min(maxX, Math.max(areaX, Math.round(customPos.x))),
        y: Math.min(maxY, Math.max(areaY, Math.round(customPos.y))),
        width: savedW,
        height: savedH,
      };
    }
  }
}
