import { useCallback, useEffect, useRef, useState } from 'react';

// Loads one page of combos, then more on request. `load(view, signal)` must
// keep its identity between renders. `pages` holds each response in order.
export function useCombos(load, view) {
  const key = JSON.stringify(view);
  const [state, setState] = useState({ pages: [], error: null, busy: true });
  const [attempt, setAttempt] = useState(0);
  const current = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    current.current = controller;
    // Old results stay visible, dimmed, while a filter change loads.
    setState((s) => ({ ...s, error: null, busy: true }));
    load(JSON.parse(key), controller.signal).then(
      (page) => setState({ pages: [page], error: null, busy: false }),
      (error) => {
        if (!controller.signal.aborted) setState({ pages: [], error, busy: false });
      },
    );
    return () => controller.abort();
  }, [load, key, attempt]);

  const more = useCallback(async (offset) => {
    const { signal } = current.current;
    setState((s) => ({ ...s, busy: true }));
    try {
      const page = await load({ ...JSON.parse(key), offset }, signal);
      if (!signal.aborted) setState((s) => ({ pages: [...s.pages, page], error: null, busy: false }));
    } catch (error) {
      if (!signal.aborted) setState((s) => ({ ...s, error, busy: false }));
    }
  }, [load, key]);

  return { ...state, more, retry: () => setAttempt((n) => n + 1) };
}

// Joins pages of a single group into one result.
export function joinPages(results) {
  const [first] = results;
  if (results.length < 2) return first;
  const combos = results.flatMap((r) => r.groups[0]?.combos ?? []);
  return { ...first, groups: [{ ...first.groups[0], combos }] };
}
