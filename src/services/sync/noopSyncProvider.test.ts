import { describe, expect, it, vi } from "vitest";
import { NoopSyncProvider } from "./noopSyncProvider";

describe("NoopSyncProvider", () => {
  it("stays offline and notifies subscribers cleanly", async () => {
    const provider = new NoopSyncProvider();
    expect(provider.status).toBe("offline");

    const listener = vi.fn();
    const unsubscribe = provider.onStatusChange(listener);
    expect(listener).toHaveBeenCalledWith("offline");

    const res = await provider.syncNow();
    expect(res.success).toBe(true);
    expect(provider.status).toBe("offline");

    unsubscribe();
  });
});
