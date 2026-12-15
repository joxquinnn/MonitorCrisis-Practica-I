import { useState, useEffect, useCallback } from 'react';

export interface EnvioRegistro {
  id: string;
  fecha_recepcion: string;
  dispositivo?: {
    estado_conexion?: string;
    nivel_bateria_porcentaje?: number;
    ultima_sincronizacion?: string;
  };
  monitoreo_tiempo_real?: {
    estado_actual?: string;
    gravedad_actual_porcentaje?: number;
    patron_motriz_actual?: string;
    alerta_atendida?: boolean;
  };
  sesion?: {
    continuada?: boolean;
    estado_final?: string;
  };
}

interface RespuestaAws {
  ok: boolean;
  total: number;
  ultimo: EnvioRegistro | null;
  historial: EnvioRegistro[];
}

const API_URL = 'https://44svg9e8a5.execute-api.us-east-1.amazonaws.com/envios';

export function useAwsEnvios(intervaloMs = 5000, limite = 50) {
  const [ultimo, setUltimo] = useState<EnvioRegistro | null>(null);
  const [historial, setHistorial] = useState<EnvioRegistro[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const recargar = useCallback(() => {
    setCargando(true);
    setRefreshTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    const consultarApi = () => {
      fetch(`${API_URL}?limit=${limite}`, { signal: controller.signal })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json() as Promise<RespuestaAws>;
        })
        .then((data) => {
          if (!data.ok) throw new Error('Error en respuesta de AWS');
          setUltimo(data.ultimo);
          setHistorial(data.historial);
          setError(null);
          setCargando(false);
        })
        .catch((err: unknown) => {
          if ((err as Error).name !== 'AbortError') {
            setError((err as Error).message);
            setCargando(false);
          }
        });
    };

    consultarApi();
    const timer = setInterval(consultarApi, intervaloMs);

    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [limite, intervaloMs, refreshTick]);

  return { ultimo, historial, cargando, error, recargar };
}