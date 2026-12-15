import { useState, type ChangeEvent, type ReactElement } from 'react';
import { useStudioStore } from '../context/StudioContext';
import type { ValidationError } from '../types/types';
import {
  STUDIO_API_BASE,
  getExportableQuestionnaire,
  recalculateAnswerSlugs,
} from '../utils/studio.utils';
import { AlertTriangleIcon, DownloadIcon } from './StudioIcons';
import styles from './ExportStep.module.css';

export function ExportStep(): ReactElement {
  const {
    questionnaire,
    theme,
    imageAssignments,
    imageFiles,
    exportProject,
    importProject,
    resetAll,
  } = useStudioStore();

  const [building, setBuilding] = useState(false);
  const [buildErrors, setBuildErrors] = useState<ValidationError[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [qErrors, setQErrors] = useState<ValidationError[]>([]);
  const [tErrors, setTErrors] = useState<ValidationError[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);

  const validate = async (): Promise<ValidationError[]> => {
    setApiError(null);
    try {
      const exportableQ = getExportableQuestionnaire(questionnaire);
      const [qRes, tRes] = await Promise.all([
        fetch(`${STUDIO_API_BASE}/api/questionnaire/validate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(exportableQ),
        }),
        fetch(`${STUDIO_API_BASE}/api/theme/validate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(theme),
        }),
      ]);

      if (!qRes.ok || !tRes.ok) {
        throw new Error('El servidor generador rechazó la solicitud de validación.');
      }

      const qData = (await qRes.json()) as { errors?: ValidationError[] };
      const tData = (await tRes.json()) as { errors?: ValidationError[] };

      const qErrs = qData.errors ?? [];
      const tErrs = tData.errors ?? [];
      setQErrors(qErrs);
      setTErrors(tErrs);
      return [...qErrs, ...tErrs];
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Error de conexión al validar el proyecto.';
      setApiError(msg);
      return [{ path: 'api', message: msg }];
    }
  };

  const handleBuild = async () => {
    setBuilding(true);
    setBuildErrors([]);
    setApiError(null);

    const allErrors = await validate();
    if (allErrors.length > 0) {
      setBuilding(false);
      return;
    }

    const formData = new FormData();
    const exportableQ = getExportableQuestionnaire(questionnaire, true);
    const qIndexMap = new Map<string, number>();
    const ansSlugMap = new Map<string, string>();

    questionnaire.questions.forEach((q, qIdx) => {
      qIndexMap.set(q.uid, qIdx);
      const computedAns = recalculateAnswerSlugs(q.answers);
      computedAns.forEach((ans) => {
        ansSlugMap.set(ans.uid, ans.id);
      });
    });

    const imagesMetadata = imageAssignments
      .filter((a) => Boolean(imageFiles[a.file_field]))
      .map((a) => ({
        role: a.role,
        question_id: a.questionUid ? qIndexMap.get(a.questionUid) : a.question_id,
        answer_id: a.answerUid ? ansSlugMap.get(a.answerUid) : a.answer_id,
        fit: a.fit ?? 'contain',
        file_field: a.file_field,
      }));

    const project = {
      questionnaire: exportableQ,
      theme,
      images: imagesMetadata,
      bg: theme.bg ?? '#1E2622',
    };

    formData.append('project', JSON.stringify(project));

    for (const assignment of imageAssignments) {
      const file = imageFiles[assignment.file_field];
      if (file) {
        formData.append(assignment.file_field, file);
      }
    }

    try {
      const res = await fetch(`${STUDIO_API_BASE}/api/build`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({ detail: 'Error al empaquetar ZIP.' }))) as {
          detail?: unknown;
        };
        if (Array.isArray(err.detail)) {
          setBuildErrors(err.detail as ValidationError[]);
        } else {
          setBuildErrors([{ path: 'build', message: String(err.detail ?? 'Error desconocido') }]);
        }
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sd_cuestionario.zip';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setBuildErrors([{ path: 'build', message: msg }]);
    } finally {
      setBuilding(false);
    }
  };

  const handleExport = () => {
    const json = exportProject();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'proyecto_vigia.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        importProject(String(ev.target?.result ?? ''));
      } catch (err: unknown) {
        setImportError(
          err instanceof Error ? err.message : 'No se pudo importar el archivo JSON.',
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const missingOriginals = imageAssignments.filter((a) => !imageFiles[a.file_field]);

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h2 className={styles.title}>Generación y exportación</h2>
        <p className={styles.subtitle}>
          Compila el paquete binario para la tarjeta SD del smartwatch o exporta la configuración en JSON.
        </p>
      </div>

      {apiError && (
        <div className={styles.errorBox} role="alert">
          <p className={styles.errorLine}>
            <AlertTriangleIcon size={16} />
            <span>{apiError}</span>
          </p>
        </div>
      )}

      <div className={styles.summaryCard}>
        <h3 className={styles.cardTitle}>Resumen de configuración</h3>

        <div className={styles.metricsGrid}>
          <div className={styles.metricItem}>
            <span className={styles.metricLabel}>Preguntas configuradas</span>
            <span className={styles.metricValue}>{questionnaire.questions.length}</span>
          </div>

          <div className={styles.metricItem}>
            <span className={styles.metricLabel}>Imágenes preparadas</span>
            <span className={styles.metricValue}>
              {imageAssignments.length - missingOriginals.length}
              {missingOriginals.length > 0 && (
                <span className={styles.metricSub}>
                  ({missingOriginals.length} pendientes)
                </span>
              )}
            </span>
          </div>

          <div className={styles.metricItem}>
            <span className={styles.metricLabel}>Tema activo</span>
            <span className={styles.metricValue}>{theme.name || 'Sin nombre'}</span>
          </div>
        </div>

        {missingOriginals.length > 0 && (
          <p className={styles.warnNote}>
            Existen {missingOriginals.length} imagen(es) asignadas sin archivo binario en la sesión actual. Si generas el paquete ahora, se omitirán dichos recursos.
          </p>
        )}
      </div>

      {(qErrors.length > 0 || tErrors.length > 0) && (
        <div className={styles.errorBox} role="alert">
          <p className={styles.errorTitle}>Observaciones pendientes antes de compilar:</p>
          {[...qErrors, ...tErrors].map((e, i) => (
            <p key={i} className={styles.errorLine}>
              <AlertTriangleIcon size={14} />
              <span>
                [{e.path || 'general'}] {e.message}
              </span>
            </p>
          ))}
        </div>
      )}

      {buildErrors.length > 0 && (
        <div className={styles.errorBox} role="alert">
          <p className={styles.errorTitle}>Errores durante la generación del paquete:</p>
          {buildErrors.map((e, i) => (
            <p key={i} className={styles.errorLine}>
              <AlertTriangleIcon size={14} />
              <span>
                [{e.path || 'general'}] {e.message}
              </span>
            </p>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => void handleBuild()}
        disabled={building}
        className={styles.buildBtn}
      >
        <DownloadIcon size={18} />
        <span>{building ? 'Compilando paquete SD…' : 'Generar y descargar sd_cuestionario.zip'}</span>
      </button>

      <div className={styles.backupSection}>
        <h3 className={styles.cardTitle}>Portabilidad y respaldo (JSON)</h3>
        <p className={styles.backupDesc}>
          Exporta la configuración completa o importa un archivo existente (`proyecto_vigia.json` o `preguntas.json`).
        </p>

        <div className={styles.actionsRow}>
          <button type="button" onClick={handleExport} className={styles.secondaryBtn}>
            Exportar configuración JSON
          </button>

          <label className={styles.secondaryBtn}>
            <span>Importar JSON</span>
            <input type="file" accept=".json" onChange={handleImport} className={styles.hiddenInput} />
          </label>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className={styles.dangerBtn}
            >
              Restablecer valores
            </button>
          ) : (
            <div className={styles.confirmGroup}>
              <button
                type="button"
                onClick={() => {
                  resetAll();
                  setConfirmReset(false);
                }}
                className={styles.confirmDangerBtn}
              >
                Confirmar reinicio
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className={styles.secondaryBtn}
              >
                Cancelar
              </button>
            </div>
          )}
        </div>

        {importError && (
          <p className={styles.errorLine} role="alert">
            <AlertTriangleIcon size={14} />
            <span>{importError}</span>
          </p>
        )}
      </div>
    </div>
  );
}