export interface EnterKeyLikeEvent {
  key: string;
  shiftKey: boolean;
  nativeEvent?: { isComposing?: boolean };
  currentTarget: { blur: () => void };
  preventDefault: () => void;
}

/**
 * Enforces the universal "Save only on Enter and exit cursor" rule:
 * - Plain Enter (not Shift+Enter, not IME composing): prevents newline/default, triggers save, and blurs focus so cursor returns to pointer.
 * - Escape: cancels focus by blurring without saving.
 * Returns true if the event was handled.
 */
export function handleEnterOnlyKeyDown(
  event: EnterKeyLikeEvent,
  onSave: () => void | Promise<void>,
  onCancel?: () => void
): boolean {
  if (event.nativeEvent?.isComposing) {
    return false;
  }

  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    void onSave();
    event.currentTarget.blur();
    return true;
  }

  if (event.key === "Escape") {
    event.preventDefault();
    onCancel?.();
    event.currentTarget.blur();
    return true;
  }

  return false;
}
