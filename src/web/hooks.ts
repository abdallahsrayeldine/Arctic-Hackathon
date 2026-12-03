"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { WebResult } from "./api";

export function useApi<T>(load: () => Promise<WebResult<T>>, deps: unknown[] = []) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean; fixture: boolean }>({ data: null, error: null, loading: true, fixture: false });
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    let stale = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    loadRef.current().then(
      (r) => {
        if (stale) return;
        if (r.ok) setState({ data: r.data, error: null, loading: false, fixture: !!r.fixture });
        else setState((s) => ({ ...s, error: r.error.message, loading: false }));
      },
      (e: unknown) => {
        if (!stale) setState((s) => ({ ...s, error: e instanceof Error ? e.message : "Request failed", loading: false }));
      },
    );
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

export function useAction<A extends unknown[], T>(fn: (...a: A) => Promise<WebResult<T>>) {
  const [state, setState] = useState<{ pending: boolean; error: string | null; data: T | null; fixture: boolean }>({ pending: false, error: null, data: null, fixture: false });
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const run = useCallback(async (...a: A): Promise<WebResult<T>> => {
    setState((s) => ({ ...s, pending: true, error: null }));
    let r: WebResult<T>;
    try {
      r = await fnRef.current(...a);
    } catch (e) {
      r = { ok: false, error: { code: "network", message: e instanceof Error ? e.message : "Request failed" } };
    }
    if (r.ok) setState({ pending: false, error: null, data: r.data, fixture: !!r.fixture });
    else setState((s) => ({ ...s, pending: false, error: r.error.message }));
    return r;
  }, []);
  const reset = useCallback(() => setState({ pending: false, error: null, data: null, fixture: false }), []);
  return { run, ...state, reset };
}
