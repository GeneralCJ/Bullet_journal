import { useEffect, useRef } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import type { DbChangeDomain } from "./types";

interface DbChangedPayload {
  domain: DbChangeDomain;
  timestamp: string;
}

const DB_CHANGED_EVENT = "db-changed";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function emitDbChanged(domain: DbChangeDomain): Promise<void> {
  if (!isTauriRuntime()) return;
  const payload: DbChangedPayload = {
    domain,
    timestamp: new Date().toISOString(),
  };
  await emit(DB_CHANGED_EVENT, payload);
}

export function useDbSubscription(
  domains: DbChangeDomain[],
  callback: () => void
): void {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;
  const domainsKey = domains.join("|");

  useEffect(() => {
    if (!isTauriRuntime()) return;
    const subscribedDomains = domainsKey
      .split("|")
      .filter(Boolean) as DbChangeDomain[];
    let disposed = false;
    let unlisten: (() => void) | null = null;

    listen<DbChangedPayload>(DB_CHANGED_EVENT, (event) => {
      const changed = event.payload?.domain;
      if (
        changed === "all" ||
        (changed && subscribedDomains.includes(changed))
      ) {
        callbackRef.current();
      }
    })
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch((err) => {
        console.error("Failed to subscribe to db-changed event:", err);
      });

    return () => {
      disposed = true;
      if (unlisten) {
        unlisten();
      }
    };
  }, [domainsKey]);
}
