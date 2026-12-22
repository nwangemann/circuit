import { useEffect, useState, type ComponentType } from 'react';

type Loader<P> = () => Promise<{ default: ComponentType<P> }>;

/**
 * A component from a lazily loaded chunk: null until the chunk has arrived, then the component.
 * Used in place of `lazy` and `Suspense` for the scene's chunks, because React holds back the
 * reveal of a suspended boundary for up to 0.3 s after it last showed a fallback, and on a fast
 * connection that wait was longer than the download. A chunk that fails to load is thrown while
 * rendering, so the nearest error boundary sees it as it would a failed `lazy`.
 *
 * `load` must be the same function on every render (declare it at module level).
 */
export function useChunk<P>(load: Loader<P>): ComponentType<P> | null {
  const [state, setState] = useState<{ part: ComponentType<P> | null; error: unknown }>({
    part: null,
    error: null,
  });
  useEffect(() => {
    let live = true;
    load().then(
      (m) => live && setState({ part: m.default, error: null }),
      (error: unknown) => live && setState({ part: null, error: error ?? new Error('chunk') }),
    );
    return () => {
      live = false;
    };
  }, [load]);
  if (state.error) throw state.error;
  return state.part;
}
