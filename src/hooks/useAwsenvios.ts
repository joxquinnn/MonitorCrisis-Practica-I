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

  const recargar = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch(`${API_URL}?limit=${limite}`, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data: RespuestaAws = await res.json();
      if (!data.ok) throw new Error('Error en respuesta de AWS');

      setUltimo(data.ultimo);
      setHistorial(data.historial);
      setError(null);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError((err as Error).message);
      }
    } finally {
      setCargando(false);
    }
  }, [limite]);

  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    recargar(controller.signal);

    const timer = setInterval(() => {
      recargar(controller.signal);
    }, intervaloMs);

    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [recargar, intervaloMs]);

  return { ultimo, historial, cargando, error, recargar };
}