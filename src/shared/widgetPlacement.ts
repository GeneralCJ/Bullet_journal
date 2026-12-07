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

const WIDGET_MARGIN = 12;
const DEFAULT_WIDGET_WIDTH = 360;
const DEFAULT_CORNER_HEIGHT = 540;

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
      return {
        x: Math.round((parsed as { x: number }).x),
        y: Math.round((parsed as { y: number }).y),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function computeWidgetPlacement(
  dock: WidgetDockPosition,
  workArea: WorkAreaRect,
  customPos?: CustomWidgetPos | null
): ComputedWidgetPlacement {
  const scale = workArea.scaleFactor > 0 ? workArea.scaleFactor : 1;
  const areaX = Math.round(workArea.x / scale);
  const areaY = Math.round(workArea.y / scale);
  const areaW = Math.round(workArea.width / scale);
  const areaH = Math.round(workArea.height / scale);

  const width = Math.min(DEFAULT_WIDGET_WIDTH, Math.max(300, areaW - WIDGET_MARGIN * 2));
  const fullHeight = Math.max(380, areaH - WIDGET_MARGIN * 2);
  const cornerHeight = Math.min(DEFAULT_CORNER_HEIGHT, fullHeight);

  switch (dock) {
    case "left":
      return {
        x: areaX + WIDGET_MARGIN,
        y: areaY + WIDGET_MARGIN,
        width,
        height: fullHeight,
      };
    case "right":
      return {
        x: areaX + areaW - width - WIDGET_MARGIN,
        y: areaY + WIDGET_MARGIN,
        width,
        height: fullHeight,
      };
    case "top-left":
      return {
        x: areaX + WIDGET_MARGIN,
        y: areaY + WIDGET_MARGIN,
        width,
        height: cornerHeight,
      };
    case "top-right":
      return {
        x: areaX + areaW - width - WIDGET_MARGIN,
        y: areaY + WIDGET_MARGIN,
        width,
        height: cornerHeight,
      };
    case "bottom-left":
      return {
        x: areaX + WIDGET_MARGIN,
        y: areaY + areaH - cornerHeight - WIDGET_MARGIN,
        width,
        height: cornerHeight,
      };
    case "bottom-right":
      return {
        x: areaX + areaW - width - WIDGET_MARGIN,
        y: areaY + areaH - cornerHeight - WIDGET_MARGIN,
        width,
        height: cornerHeight,
      };
    case "custom": {
      if (!customPos) {
        return computeWidgetPlacement("left", workArea, null);
      }
      const maxX = areaX + Math.max(0, areaW - width);
      const maxY = areaY + Math.max(0, areaH - cornerHeight);
      return {
        x: Math.min(maxX, Math.max(areaX, customPos.x)),
        y: Math.min(maxY, Math.max(areaY, customPos.y)),
        width,
        height: cornerHeight,
      };
    }
  }
}
