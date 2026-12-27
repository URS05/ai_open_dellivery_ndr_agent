import { useCallback, useEffect, useState } from "react";
import { ApiError, request } from "./api";

export function useLive<T>(path: string, every = 3000) {
  const [data, setData] = useState<T>();
  const [lost, setLost] = useState<ApiError>();
  const [refused, setRefused] = useState<ApiError>();

  const load = useCallback(
    async (work: () => Promise<T>, report: (error?: ApiError) => void) => {
      try {
        setData(await work());
        report(undefined);
        return true;
      } catch (failure) {
        report(failure instanceof ApiError ? failure : new ApiError(0));
        return false;
      }
    },
    [],
  );

  const run = useCallback((work: () => Promise<T>) => load(work, setRefused), [load]);
  const refresh = useCallback(() => load(() => request<T>(path), setLost), [path, load]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, every);
    return () => clearInterval(timer);
  }, [refresh, every]);

  return { data, error: refused ?? lost, refresh, run };
}
