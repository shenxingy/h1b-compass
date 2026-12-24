"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RentData } from "@/lib/types";

const RENT_URL = "/data/rent.json";
const BEDROOM_FIELDS = ["fmr_0", "fmr_1", "fmr_2", "fmr_3", "fmr_4"] as const;

interface RentDataState {
  rent: RentData | null;
  loading: boolean;
  /** Short reason for the last failed load; kept while a retry is in flight. */
  error: string | null;
  /** Re-fetch fresh rent data. Ignored while a request is already in flight. */
  retry: () => void;
}

type LoadState = Omit<RentDataState, "retry">;

// ─── Fetch + validation ──────────────────────────────────────────────────────

class RentLoadError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** fmr_fy is optional; when present it names a fiscal year per bedroom. */
function isOptionalYearList(value: unknown): boolean {
  return (
    value === undefined ||
    (Array.isArray(value) &&
      value.length === BEDROOM_FIELDS.length &&
      value.every((year) => Number.isInteger(year)))
  );
}

/** hud_areas is optional; when present every contributor needs a name, a
 * fiscal year and one value per bedroom (the year label reads all three). */
function isOptionalHudAreaList(value: unknown): boolean {
  return (
    value === undefined ||
    (Array.isArray(value) &&
      value.every(
        (area) =>
          isRecord(area) &&
          typeof area.code === "string" &&
          typeof area.name === "string" &&
          Number.isInteger(area.fy) &&
          Array.isArray(area.fmr) &&
          area.fmr.length === BEDROOM_FIELDS.length &&
          area.fmr.every((fmr) => Number.isFinite(fmr)),
      ))
  );
}

/** Accepts any well-formed catalog, including one with no areas: missing MSAs
 * are a successful "no rent data" result, distinct from a failed load. */
function parseRentCatalog(payload: unknown): RentData {
  if (!isRecord(payload) || !isRecord(payload.areas)) {
    throw new RentLoadError("invalid data");
  }
  for (const entry of Object.values(payload.areas)) {
    if (
      !isRecord(entry) ||
      !BEDROOM_FIELDS.every((field) => Number.isFinite(entry[field])) ||
      !isOptionalYearList(entry.fmr_fy) ||
      !isOptionalHudAreaList(entry.hud_areas)
    ) {
      throw new RentLoadError("invalid data");
    }
  }
  return payload.areas as RentData;
}

async function fetchRent(signal: AbortSignal, fresh: boolean): Promise<RentData> {
  let res: Response;
  try {
    res = await fetch(RENT_URL, { signal, cache: fresh ? "no-store" : "default" });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new RentLoadError("network error");
  }
  if (!res.ok) throw new RentLoadError(`HTTP ${res.status}`);
  let payload: unknown;
  try {
    payload = await res.json();
  } catch (err) {
    if (signal.aborted) throw err;
    throw new RentLoadError("invalid data");
  }
  return parseRentCatalog(payload);
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useRentData(): RentDataState {
  const [state, setState] = useState<LoadState>({
    rent: null,
    loading: true,
    error: null,
  });
  // Monotonic request id: only the newest request may write state.
  const requestIdRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(async (fresh: boolean) => {
    const requestId = ++requestIdRef.current;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    try {
      const rent = await fetchRent(controller.signal, fresh);
      if (requestId !== requestIdRef.current) return;
      setState({ rent, loading: false, error: null });
    } catch (err) {
      if (requestId !== requestIdRef.current || controller.signal.aborted) return;
      const reason = err instanceof RentLoadError ? err.message : "network error";
      setState((s) => ({ rent: s.rent, loading: false, error: reason }));
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }, []);

  useEffect(() => {
    // load() sets state only after its fetch has answered, never during the effect itself.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(false);
    return () => {
      // Invalidate and cancel anything in flight (unmount / StrictMode replay).
      requestIdRef.current += 1;
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, [load]);

  const retry = useCallback(() => {
    // Coalesce repeated clicks: one request at a time.
    if (controllerRef.current) return;
    setState((s) => ({ ...s, loading: true }));
    load(true);
  }, [load]);

  return { ...state, retry };
}
