import type { ReactElement } from 'react';
import { BatteryIcon } from '../../icons/BatteryIcon';
import { ClockIcon } from '../../icons/ClockIcon';
import type { DevicePayload } from '../../types/dashboard.types';
import { resolveConnection } from '../../utils/clinical.utils';
import { formatLocalDateTime, formatPercent } from '../../utils/format.utils';
import styles from './Header.module.css';

export type ActiveView = 'monitor' | 'studio';

interface HeaderProps {
  dispositivo: DevicePayload | null;
  isConnected: boolean;
  activeView: ActiveView;
  onViewChange: (view: ActiveView) => void;
}

/** Navbar superior clínica con estado de telemetría en vivo y navegación entre vistas. */
export function Header({
  dispositivo,
  isConnected,
  activeView,
  onViewChange,
}: HeaderProps): ReactElement {
  const connection = resolveConnection(dispositivo?.estado_conexion, isConnected);
  const battery = formatPercent(dispositivo?.nivel_bateria_porcentaje ?? null);
  const lastSync = formatLocalDateTime(dispositivo?.ultima_sincronizacion ?? null);

  return (
    <header className={styles.header}>
      <nav className={styles.nav} aria-label="Navegación principal">
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true" />
          <span className={styles.brandName}>Vigía</span>
        </div>

        <div className={styles.statusGroup} role="group" aria-label="Estado del dispositivo">
          <p
            className={`${styles.chip} ${connection.connected ? styles.chipOk : styles.chipOff}`}
            role="status"
          >
            <span className={styles.chipIcon} aria-hidden="true">
              {connection.connected ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              )}
            </span>
            <span>{connection.label}</span>
          </p>

          <p className={styles.chip}>
            <span className={styles.chipIcon} aria-hidden="true">
              <BatteryIcon percent={dispositivo?.nivel_bateria_porcentaje ?? null} />
            </span>
            <span>
              <span className={styles.chipLabel}>Batería:</span>{' '}
              <span className={styles.numValue}>{battery ?? 'Sin datos disponibles'}</span>
            </span>
          </p>

          <p className={styles.chip} title="Última sincronización recibida">
            <span className={styles.chipIcon} aria-hidden="true">
              <ClockIcon size={16} />
            </span>
            <span>
              <span className={styles.chipLabel}>Sync:</span>{' '}
              <span className={styles.numValue}>{lastSync ?? 'Sin datos disponibles'}</span>
            </span>
          </p>
        </div>

        <div className={styles.viewSwitcher} role="tablist" aria-label="Vistas del sistema">
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'monitor'}
            className={`${styles.viewTab} ${activeView === 'monitor' ? styles.viewTabActive : ''}`}
            onClick={() => onViewChange('monitor')}
          >
            Monitor de crisis
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'studio'}
            className={`${styles.viewTab} ${activeView === 'studio' ? styles.viewTabActive : ''}`}
            onClick={() => onViewChange('studio')}
          >
            Personalización del dispositivo
          </button>
        </div>
      </nav>
    </header>
  );
}