import { describe, expect, it, vi } from "vitest";
import { handleEnterOnlyKeyDown } from "./enterSave";

function makeKeyEvent(
  key: string,
  overrides: { shiftKey?: boolean; nativeComposing?: boolean } = {}
) {
  const blur = vi.fn();
  const preventDefault = vi.fn();
  const event = {
    key,
    shiftKey: overrides.shiftKey ?? false,
    nativeEvent: { isComposing: overrides.nativeComposing ?? false },
    currentTarget: { blur },
    preventDefault,
  };
  return { event, blur, preventDefault };
}

describe("handleEnterOnlyKeyDown", () => {
  it("saves and blurs on plain Enter", () => {
    const onSave = vi.fn();
    const { event, blur, preventDefault } = makeKeyEvent("Enter");

    const handled = handleEnterOnlyKeyDown(event, onSave);

    expect(handled).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(blur).toHaveBeenCalledTimes(1);
  });

  it("allows newline on Shift+Enter without saving or blurring", () => {
    const onSave = vi.fn();
    const { event, blur, preventDefault } = makeKeyEvent("Enter", {
      shiftKey: true,
    });

    const handled = handleEnterOnlyKeyDown(event, onSave);

    expect(handled).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
    expect(blur).not.toHaveBeenCalled();
  });

  it("ignores IME composing Enter", () => {
    const onSave = vi.fn();
    const { event, blur, preventDefault } = makeKeyEvent("Enter", {
      nativeComposing: true,
    });

    const handled = handleEnterOnlyKeyDown(event, onSave);

    expect(handled).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
    expect(blur).not.toHaveBeenCalled();
  });

  it("blurs without saving on Escape", () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    const { event, blur, preventDefault } = makeKeyEvent("Escape");

    const handled = handleEnterOnlyKeyDown(event, onSave, onCancel);

    expect(handled).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(blur).toHaveBeenCalledTimes(1);
  });
});
