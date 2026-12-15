import { useCallback, useEffect, useState } from 'react';
import type { ApiSpec } from '../types/types';
import { STUDIO_API_BASE } from '../utils/studio.utils';

export type ApiConnectionStatus = 'connecting' | 'connected' | 'disconnected';

export function useApiSpec() {
  const [spec, setSpec] = useState<ApiSpec | null>(null);
  const [status, setStatus] = useState<ApiConnectionStatus>('connecting');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setStatus('connecting');
    setError(null);
    setAttempt((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    fetch(`${STUDIO_API_BASE}/api/spec`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<ApiSpec>;
      })
      .then((data) => {
        setSpec(data);
        setStatus('connected');
        setError(null);
      })
      .catch((err: unknown) => {
        if ((err as Error).name !== 'AbortError') {
          setStatus('disconnected');
          setError((err as Error).message || 'No se pudo conectar con el servicio generador.');
        }
      });

    return () => {
      controller.abort();
    };
  }, [attempt]);

  return { spec, status, error, retry };
}