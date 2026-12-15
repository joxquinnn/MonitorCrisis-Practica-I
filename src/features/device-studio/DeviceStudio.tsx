import { useState, type ReactElement } from 'react';
import { useApiSpec } from './hooks/useApiSpec';
import { QuestionnaireStep } from './components/QuestionnaireStep';
import { ImagesStep } from './components/ImagesStep';
import { ThemeStep } from './components/ThemeStep';
import { ExportStep } from './components/ExportStep';
import { AlertTriangleIcon, ArrowLeftIcon, ArrowRightIcon } from './components/StudioIcons';
import styles from './DeviceStudio.module.css';

const STEPS = ['Preguntas', 'Imágenes', 'Tema', 'Exportar'] as const;
type Step = (typeof STEPS)[number];

export function DeviceStudio(): ReactElement {
  const [activeStep, setActiveStep] = useState<Step>('Preguntas');
  const { spec, status, error, retry } = useApiSpec();

  const currentIdx = STEPS.indexOf(activeStep);

  return (
    <div className={styles.wrapper}>
      <div className={styles.toolbar}>
        <div className={styles.stepper} role="tablist" aria-label="Pasos de configuración">
          {STEPS.map((step, index) => {
            const isActive = activeStep === step;
            return (
              <button
                key={step}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveStep(step)}
                className={`${styles.stepBtn} ${isActive ? styles.stepBtnActive : ''}`}
              >
                <span className={styles.stepIndex}>{index + 1}</span>
                <span>{step}</span>
              </button>
            );
          })}
        </div>

        <div
          className={`${styles.apiBadge} ${
            status === 'connected' ? styles.apiOk : status === 'disconnected' ? styles.apiOff : ''
          }`}
          role="status"
        >
          <span className={styles.dot} aria-hidden="true" />
          {status === 'connecting' && <span>Conectando con servicio generador…</span>}
          {status === 'connected' && (
            <span>
              Generador activo
              {spec?.lvgl_version ? ` · LVGL ${spec.lvgl_version}` : ''}
            </span>
          )}
          {status === 'disconnected' && (
            <>
              <span>Servicio generador sin conexión</span>
              <button type="button" onClick={retry} className={styles.retryBtn}>
                Reintentar
              </button>
            </>
          )}
        </div>
      </div>

      {error && status === 'disconnected' && (
        <div className={styles.alertBanner} role="alert">
          <span className={styles.alertText}>
            <AlertTriangleIcon size={18} />
            <span>
              No hay respuesta del servicio local de generación ({error}). Verifica que el
              servidor backend esté en ejecución.
            </span>
          </span>
          <button type="button" onClick={retry} className={styles.alertRetry}>
            Reintentar conexión
          </button>
        </div>
      )}

      {activeStep === 'Preguntas' && <QuestionnaireStep spec={spec} />}
      {activeStep === 'Imágenes' && <ImagesStep />}
      {activeStep === 'Tema' && <ThemeStep spec={spec} />}
      {activeStep === 'Exportar' && <ExportStep />}

      <div className={styles.footerNav}>
        <button
          type="button"
          onClick={() => {
            if (currentIdx > 0) setActiveStep(STEPS[currentIdx - 1]);
          }}
          disabled={currentIdx === 0}
          className={styles.navBtnSecondary}
        >
          <ArrowLeftIcon size={16} />
          <span>Paso anterior</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (currentIdx < STEPS.length - 1) setActiveStep(STEPS[currentIdx + 1]);
          }}
          disabled={currentIdx === STEPS.length - 1}
          className={styles.navBtnPrimary}
        >
          <span>Siguiente paso</span>
          <ArrowRightIcon size={16} />
        </button>
      </div>
    </div>
  );
}