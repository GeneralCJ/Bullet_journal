import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type TextareaHTMLAttributes,
} from "react";
import { handleEnterOnlyKeyDown } from "./enterSave";

export interface AutoGrowMetrics {
  hasLayoutRect: boolean;
  clientWidth: number;
  scrollHeight: number;
  borderTopWidth: number;
  borderBottomWidth: number;
  paddingTop: number;
  paddingBottom: number;
  fontSize: number;
}

export function computeAutoGrowHeight(m: AutoGrowMetrics): number | null {
  if (!m.hasLayoutRect || m.clientWidth <= 0 || m.scrollHeight <= 0) {
    return null;
  }
  const borderY = Math.ceil(m.borderTopWidth + m.borderBottomWidth);
  const minOneLineContentAndPad = Math.ceil(
    Math.max(m.fontSize, 12) * 1.4 + m.paddingTop + m.paddingBottom
  );
  return Math.max(m.scrollHeight, minOneLineContentAndPad) + borderY + 4;
}

interface AutoGrowTextareaProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onKeyDown"> {
  onEnterSave?: () => void | Promise<void>;
  onEscapeCancel?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
}

/**
 * Auto-expanding textarea that grows vertically to fit all written lines
 * without internal scrolling, and saves + exits focus on plain Enter.
 */
export function AutoGrowTextarea({
  onEnterSave,
  onEscapeCancel,
  onKeyDown,
  value,
  rows = 1,
  className = "",
  ...rest
}: AutoGrowTextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const syncHeight = useCallback(() => {
    const el = ref.current;
    if (!el) return;

    const hasLayoutRect = el.getClientRects().length > 0;
    if (!hasLayoutRect || el.clientWidth <= 0) {
      el.style.height = "";
      return;
    }

    el.style.height = "auto";
    const computed = window.getComputedStyle(el);
    const nextHeight = computeAutoGrowHeight({
      hasLayoutRect,
      clientWidth: el.clientWidth,
      scrollHeight: el.scrollHeight,
      borderTopWidth: Number.parseFloat(computed.borderTopWidth) || 0,
      borderBottomWidth: Number.parseFloat(computed.borderBottomWidth) || 0,
      paddingTop: Number.parseFloat(computed.paddingTop) || 0,
      paddingBottom: Number.parseFloat(computed.paddingBottom) || 0,
      fontSize: Number.parseFloat(computed.fontSize) || 14,
    });

    el.style.height = nextHeight !== null ? `${nextHeight}px` : "";
  }, []);

  useLayoutEffect(() => {
    syncHeight();
  }, [value, syncHeight]);

  useEffect(() => {
    const el = ref.current;
    let active = true;
    const rafId = window.requestAnimationFrame(() => {
      if (active) syncHeight();
    });

    window.addEventListener("resize", syncHeight);
    window.addEventListener("focus", syncHeight);

    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        if (active) syncHeight();
      });
      observer.observe(el);
    }

    void document.fonts?.ready?.then(() => {
      if (active) syncHeight();
    });

    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", syncHeight);
      window.removeEventListener("focus", syncHeight);
      observer?.disconnect();
    };
  }, [syncHeight]);

  return (
    <textarea
      {...rest}
      ref={ref}
      rows={rows}
      value={value}
      onKeyDown={(e) => {
        if (onEnterSave) {
          handleEnterOnlyKeyDown(e, onEnterSave, onEscapeCancel);
        }
        onKeyDown?.(e);
      }}
      className={`overflow-hidden resize-none ${className}`}
    />
  );
}
