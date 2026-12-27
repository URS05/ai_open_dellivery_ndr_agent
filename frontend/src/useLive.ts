import { useCallback, useEffect, useState } from "react";
import { ApiError, request } from "./api";

export function useLive<T>(path: string, every = 3000) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<ApiError>();

  const run = useCallback(async (work: () => Promise<T>) => {
    try {
      setData(await work());
      setError(undefined);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure : new ApiError(0));
    }
  }, []);

  const refresh = useCallback(() => run(() => request<T>(path)), [path, run]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, every);
    return () => clearInterval(timer);
  }, [refresh, every]);

  return { data, error, refresh, run };
}
