import type { ComponentProps, ReactElement } from 'react';
import { useMemo, useState } from 'react';
import { AlertsSummary } from '../components/AlertsSummary/AlertsSummary';
import { Banner } from '../components/Banner/Banner';
import { DeviceStatus } from '../components/DeviceStatus/DeviceStatus';
import { Header, type ActiveView } from '../components/Header/Header';
import { LiveMonitor } from '../components/LiveMonitor/LiveMonitor';
import { RecurrentManifestations } from '../components/RecurrentManifestations/RecurrentManifestations';
import { TopSymptom } from '../components/TopSymptom/TopSymptom';
import { DeviceStudio } from '../features/device-studio/DeviceStudio';
import { StudioProvider } from '../features/device-studio/context/StudioContext';
import { useAwsEnvios } from '../hooks/useAwsenvios';
import { isAlertState } from '../utils/clinical.utils';
import styles from '../styles/Dashboard.module.css';

type DispositivoProp = ComponentProps<typeof DeviceStatus>['dispositivo'];
type LiveProp = ComponentProps<typeof LiveMonitor>['live'];
type AlertasProp = ComponentProps<typeof AlertsSummary>['alertas'];
type MasFrecuenteProp = ComponentProps<typeof TopSymptom>['masFrecuente'];
type ManifestacionesProp = ComponentProps<typeof RecurrentManifestations>['manifestaciones'];

interface EstadisticasPayload {
  estadisticas_agregadas?: {
    alertas?: AlertasProp;
    sintomas?: {
      mas_frecuente?: MasFrecuenteProp;
      manifestaciones_recurrentes?: ManifestacionesProp;
    };
  };
}

const IGNORED_PATTERNS = new Set(['en reposo', 'sin registro', 'normal', '']);

export default function Dashboard(): ReactElement {
  const [activeView, setActiveView] = useState<ActiveView>('monitor');
  const { ultimo, historial, cargando, error } = useAwsEnvios(5000, 50);

  const registro = ultimo as (typeof ultimo & EstadisticasPayload) | null;

  const dispositivo: DispositivoProp = registro?.dispositivo
    ? {
        estado_conexion: registro.dispositivo.estado_conexion ?? 'Conectado',
        nivel_bateria_porcentaje: registro.dispositivo.nivel_bateria_porcentaje ?? 0,
        ultima_sincronizacion:
          registro.dispositivo.ultima_sincronizacion ?? registro.fecha_recepcion,
      }
    : null;

  const live: LiveProp = registro?.monitoreo_tiempo_real
    ? {
        estado_actual: registro.monitoreo_tiempo_real.estado_actual ?? 'Normal',
        gravedad_actual_porcentaje:
          registro.monitoreo_tiempo_real.gravedad_actual_porcentaje ?? 0,
        patron_motriz_actual:
          registro.monitoreo_tiempo_real.patron_motriz_actual ?? 'Sin registro',
        alerta_atendida: registro.monitoreo_tiempo_real.alerta_atendida ?? false,
      }
    : null;

  /**
   * Calcula estadísticas reales a partir del historial de DynamoDB cuando el payload
   * entrante no trae `estadisticas_agregadas` precalculadas. No inventa datos.
   */
  const { alertasCalculadas, sintomasCalculados } = useMemo(() => {
    if (registro?.estadisticas_agregadas) {
      return {
        alertasCalculadas: registro.estadisticas_agregadas.alertas ?? null,
        sintomasCalculados: registro.estadisticas_agregadas.sintomas ?? null,
      };
    }

    if (historial.length === 0) {
      return { alertasCalculadas: null, sintomasCalculados: null };
    }

    const alertRecords = historial.filter((item) =>
      isAlertState(item.monitoreo_tiempo_real?.estado_actual ?? null),
    );

    const alertas: AlertasProp = {
      total_rango_fecha: alertRecords.length,
      variacion_periodo_anterior: null,
      ultima_alerta_registrada: alertRecords[0]?.fecha_recepcion ?? null,
    };

    const counts = new Map<string, { label: string; count: number }>();
    for (const item of alertRecords) {
      const rawPattern = item.monitoreo_tiempo_real?.patron_motriz_actual?.trim() ?? '';
      if (IGNORED_PATTERNS.has(rawPattern.toLowerCase())) continue;
      const key = rawPattern.toLowerCase();
      const prev = counts.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        counts.set(key, { label: rawPattern, count: 1 });
      }
    }

    const sorted = Array.from(counts.values()).sort((a, b) => b.count - a.count);
    const totalSymptomatic = sorted.reduce((acc, item) => acc + item.count, 0);

    if (sorted.length === 0 || totalSymptomatic === 0) {
      return {
        alertasCalculadas: alertas,
        sintomasCalculados: { mas_frecuente: null, manifestaciones_recurrentes: [] },
      };
    }

    const top = sorted[0];
    const masFrecuente: MasFrecuenteProp = {
      nombre: top.label,
      registros: top.count,
      porcentaje_incidencia: (top.count / totalSymptomatic) * 100,
    };

    const manifestaciones: ManifestacionesProp = sorted.map((entry) => ({
      sintoma: entry.label,
      frecuencia: entry.count,
      porcentaje: (entry.count / totalSymptomatic) * 100,
    }));

    return {
      alertasCalculadas: alertas,
      sintomasCalculados: {
        mas_frecuente: masFrecuente,
        manifestaciones_recurrentes: manifestaciones,
      },
    };
  }, [registro, historial]);

  const isConnected =
    !error && Boolean(registro) && dispositivo?.estado_conexion !== 'Desconectado';

  return (
    <StudioProvider>
      <div className={styles.page}>
        <Header
          dispositivo={dispositivo}
          isConnected={isConnected}
          activeView={activeView}
          onViewChange={setActiveView}
        />

        <main className={styles.main} id="dashboard">
          {activeView === 'monitor' ? (
            <>
              <Banner
                eyebrow="Telemetría clínica"
                title="Monitoreo de crisis en tiempo real"
                description="Supervisión continua del estado del paciente, nivel de gravedad y actividad del dispositivo sincronizado."
              />

              {!registro && (
                <p className={styles.status} role="status" aria-live="polite">
                  {error
                    ? `Error al conectar con AWS (${error})`
                    : cargando
                      ? 'Sincronizando registros desde AWS…'
                      : 'Esperando el primer envío desde la aplicación móvil…'}
                </p>
              )}

              <section className={styles.section} aria-labelledby="sec-current">
                <div className={styles.sectionHead}>
                  <h2 className={styles.sectionTitle} id="sec-current">
                    Estado actual
                  </h2>
                </div>
                <div className={styles.gridPrimary}>
                  <LiveMonitor live={live} />
                  <DeviceStatus dispositivo={dispositivo} isConnected={isConnected} />
                </div>
              </section>

              <section className={styles.section} aria-labelledby="sec-summary">
                <div className={styles.sectionHead}>
                  <h2 className={styles.sectionTitle} id="sec-summary">
                    Resumen del período
                  </h2>
                </div>
                <div className={styles.gridSummary}>
                  <div className={styles.stack}>
                    <AlertsSummary alertas={alertasCalculadas} />
                    <TopSymptom masFrecuente={sintomasCalculados?.mas_frecuente ?? null} />
                  </div>
                  <RecurrentManifestations
                    manifestaciones={sintomasCalculados?.manifestaciones_recurrentes ?? []}
                  />
                </div>
              </section>
            </>
          ) : (
            <>
              <Banner
                eyebrow="Configuración de firmware"
                title="Personalización del smartwatch"
                description="Configuración de cuestionarios interactivos, recursos gráficos, tema visual y paquete de despliegue para tarjeta SD (ESP32-S3 / LVGL 9)."
              />
              <DeviceStudio />
            </>
          )}

          <p className={styles.footnote}>
            Vigía · Sistema clínico de monitoreo y configuración de dispositivo.
          </p>
        </main>
      </div>
    </StudioProvider>
  );
}