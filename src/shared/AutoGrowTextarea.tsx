import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type TextareaHTMLAttributes,
} from "react";
import { handleEnterOnlyKeyDown } from "./enterSave";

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
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useLayoutEffect(() => {
    syncHeight();
  }, [value, syncHeight]);

  useEffect(() => {
    window.addEventListener("resize", syncHeight);
    return () => window.removeEventListener("resize", syncHeight);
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
