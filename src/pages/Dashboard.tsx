import type { ComponentProps, ReactElement } from 'react';
import { useState } from 'react';
import { AlertsSummary } from '../components/AlertsSummary/AlertsSummary';
import { Banner } from '../components/Banner/Banner';
import { DeviceStatus } from '../components/DeviceStatus/DeviceStatus';
import { Header } from '../components/Header/Header';
import { LiveMonitor } from '../components/LiveMonitor/LiveMonitor';
import { RecurrentManifestations } from '../components/RecurrentManifestations/RecurrentManifestations';
import { TopSymptom } from '../components/TopSymptom/TopSymptom';
import { useAwsEnvios } from '../hooks/useAwsenvios';
import type { DeviceScenario } from '../types/dashboard.types';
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

const SCENARIOS: DeviceScenario[] = [
  { id: 'aws-live', label: 'App Móvil · AWS Cloud' },
];

export default function Dashboard(): ReactElement {
  const [activeDeviceId, setActiveDeviceId] = useState<string>(SCENARIOS[0].id);
  const { ultimo, cargando, error } = useAwsEnvios(5000, 50);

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

  const alertas = registro?.estadisticas_agregadas?.alertas ?? null;
  const sintomas = registro?.estadisticas_agregadas?.sintomas ?? null;

  const isConnected =
    !error && Boolean(registro) && dispositivo?.estado_conexion !== 'Desconectado';

  const activeLabel =
    SCENARIOS.find((scenario) => scenario.id === activeDeviceId)?.label ?? 'App Móvil · AWS Cloud';

  return (
    <div className={styles.page}>
      <Header
        dispositivo={dispositivo}
        isConnected={isConnected}
        scenarios={SCENARIOS}
        activeDeviceId={activeDeviceId}
        onScenarioChange={setActiveDeviceId}
      />

      <main className={styles.main} id="dashboard">
        <Banner deviceLabel={activeLabel} />

        {!registro && (
          <p className={styles.status} role="status" aria-live="polite">
            {error
              ? `Error al conectar con AWS… (${error})`
              : cargando
                ? 'Cargando datos desde AWS…'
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
              <AlertsSummary alertas={alertas} />
              <TopSymptom masFrecuente={sintomas?.mas_frecuente ?? null} />
            </div>
            <RecurrentManifestations
              manifestaciones={sintomas?.manifestaciones_recurrentes ?? []}
            />
          </div>
        </section>

        <p className={styles.footnote}>Vigía · Datos sincronizados desde AWS DynamoDB.</p>
      </main>
    </div>
  );
}