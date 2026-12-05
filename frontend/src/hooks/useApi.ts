import { useCallback, useEffect, useState, type DependencyList } from "react";

export interface ApiState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
}

export type UseApiResult<T> = ApiState<T> & { reload: () => void };

/**
 * Run `load` when `deps` change and expose the result.
 * Stale responses are ignored, so a fast change of filters cannot show old data.
 */
export default function useApi<T>(load: () => Promise<T>, deps: DependencyList): UseApiResult<T> {
  const [state, setState] = useState<ApiState<T>>({ data: null, error: null, loading: true });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setState((previous) => ({ ...previous, loading: true, error: null }));
    load().then(
      (data) => active && setState({ data, error: null, loading: false }),
      (error: unknown) => active && setState({ data: null, error, loading: false }),
    );
    return () => {
      active = false;
    };
    // `load` is an inline closure; callers list the values it depends on in `deps`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}
