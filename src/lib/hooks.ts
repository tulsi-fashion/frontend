import { useEffect, useRef, useState } from 'react';

/*
 * Visited pages are kept alive in hidden React <Activity> boundaries (next.config `cacheComponents`).
 * When a tab is shown again its state is still there, but every effect runs again. These helpers keep
 * that revisit a "silent refresh": data stays on screen and only real changes reset anything.
 */

/**
 * Runs `fn` only when `key` actually changes; it does not run on mount or when a hidden tab is shown again.
 * Use it for "filters changed, so go back to page 1" logic instead of `useEffect(() => setPage(1), [...filters])`.
 */
export function useOnChange(key: string, fn: () => void) {
  const prev = useRef(key);
  useEffect(() => {
    if (prev.current === key) return;
    prev.current = key;
    fn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/**
 * Splits a `loading` flag into a first load (show skeletons) and a refresh (keep the data, show a RefreshBar).
 * `loaded` turns true after the first time `loading` goes back to false, and stays true.
 */
export function useLoadPhase(loading: boolean) {
  const [loaded, setLoaded] = useState(false);
  if (!loading && !loaded) setLoaded(true); // adjust-state-during-render: no extra commit, no flash
  return { initialLoading: loading && !loaded, refreshing: loading && loaded };
}
