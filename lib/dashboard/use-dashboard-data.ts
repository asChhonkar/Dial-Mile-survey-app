"use client";

import { useCallback, useEffect, useState } from "react";

export interface DataError {
  status: number | null; // HTTP status, or null for a network failure
  message: string;
}

export interface DataResult<T> {
  /** Latest successful payload. May belong to a previous URL while a refetch runs ("keep the frame"). */
  data: T | null;
  /** True when `data` was fetched for a different URL than the current one. */
  isStale: boolean;
  /** First load: nothing to show yet → skeleton. */
  isLoading: boolean;
  /** A request is in flight while older data is on screen → dim, don't flash a skeleton. */
  isRefreshing: boolean;
  /** Error for the current request (null while a retry is in flight). */
  error: DataError | null;
  /** Error with no usable data for the current URL → show the error state with Retry. */
  isBlockingError: boolean;
  fetchedAt: number | null;
  retry: () => void;
}

interface State<T> {
  key: string | null; // request key that produced this state
  dataUrl: string | null;
  data: T | null;
  error: DataError | null;
  fetchedAt: number | null;
}

async function readError(res: Response): Promise<string> {
  try {
    const body: unknown = await res.json();
    if (body && typeof body === "object" && "error" in body && typeof body.error === "string") return body.error;
  } catch {
    /* not JSON */
  }
  if (res.status === 404) return "This data endpoint is not available yet (404).";
  return `Request failed (${res.status}).`;
}

/**
 * Plain-fetch data hook (no state library, by project decision).
 * - `url = null` disables fetching.
 * - Changing `refreshSignal` refetches the same URL (the shell bumps it every 30 s while the tab
 *   is visible, and on the manual Refresh button).
 */
export function useDashboardData<T>(url: string | null, refreshSignal = 0): DataResult<T> {
  const [retryCount, setRetryCount] = useState(0);
  const reqKey = url ? `${url}#${refreshSignal}#${retryCount}` : null;
  const [state, setState] = useState<State<T>>({
    key: null,
    dataUrl: null,
    data: null,
    error: null,
    fetchedAt: null,
  });

  useEffect(() => {
    if (!url || !reqKey) return;
    const ctrl = new AbortController();
    fetch(url, { signal: ctrl.signal, cache: "no-store", headers: { accept: "application/json" } })
      .then(async (res) => {
        if (!res.ok) throw { status: res.status, message: await readError(res) } satisfies DataError;
        return (await res.json()) as T;
      })
      .then((data) => {
        setState({ key: reqKey, dataUrl: url, data, error: null, fetchedAt: Date.now() });
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        const error: DataError =
          err && typeof err === "object" && "message" in err && "status" in err
            ? (err as DataError)
            : { status: null, message: "Could not reach the dashboard API. Is the dev server running?" };
        setState((s) => ({ ...s, key: reqKey, error }));
      });
    return () => ctrl.abort();
  }, [url, reqKey]);

  const retry = useCallback(() => setRetryCount((c) => c + 1), []);

  const inFlight = reqKey !== null && state.key !== reqKey;
  const error = inFlight ? null : state.error;
  const isStale = state.dataUrl !== url;

  return {
    data: state.data,
    isStale,
    isLoading: inFlight && state.data === null,
    isRefreshing: inFlight && state.data !== null,
    error,
    isBlockingError: error !== null && (state.data === null || isStale),
    fetchedAt: state.fetchedAt,
    retry,
  };
}
