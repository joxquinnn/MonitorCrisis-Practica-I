import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useStudioStore } from '../context/StudioContext';
import type { ImageAssignment } from '../types/types';
import { imageLogger, type ImageLogEntry } from '../utils/imageLogger';
import { STUDIO_API_BASE } from '../utils/studio.utils';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ImageUploadIcon,
} from './StudioIcons';
import styles from './ImagesStep.module.css';

interface SlotConfig {
  role: ImageAssignment['role'];
  questionUid?: string;
  answerUid?: string;
  label: string;
  file_field: string;
  isSquare?: boolean;
}

export function ImagesStep(): ReactElement {
  const {
    questionnaire,
    theme,
    imageAssignments,
    imageFiles,
    setImageAssignment,
    removeImageAssignment,
    setImageFile,
    removeImageFile,
  } = useStudioStore();

  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [uploadErrors, setUploadErrors] = useState<Record<string, string>>({});
  const [dragOverField, setDragOverField] = useState<string | null>(null);
  const [logs, setLogs] = useState<ImageLogEntry[]>([]);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    return imageLogger.subscribe((newLogs) => {
      setLogs([...newLogs]);
    });
  }, []);

  const handleFileChange = async (slot: SlotConfig, file: File) => {
    const { file_field: field, role, questionUid, answerUid, label } = slot;
    setUploadingField(field);
    setUploadErrors((prev) => ({ ...prev, [field]: '' }));

    const formData = new FormData();
    formData.append('file', file);
    formData.append('role', role);
    const existing = imageAssignments.find((a) => a.file_field === field);
    const currentFit = existing?.fit ?? 'contain';
    formData.append('fit', currentFit);
    if (theme.bg) {
      formData.append('bg', theme.bg);
    }

    try {
      const res = await fetch(`${STUDIO_API_BASE}/api/images/preview`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({ detail: 'Error al procesar la imagen.' }))) as {
          detail?: unknown;
        };
        const rawDetail =
          typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail ?? '');
        const userMessage =
          rawDetail.toLowerCase().includes('límite') || rawDetail.toLowerCase().includes('pesa')
            ? 'El archivo excede el tamaño máximo permitido para el dispositivo.'
            : 'No se pudo procesar la imagen. Verifica que sea PNG, JPEG o WebP.';

        imageLogger.log({
          slotLabel: label,
          role,
          filename: file.name,
          message: `Error de procesamiento: ${rawDetail}`,
          level: 'error',
        });
        throw new Error(userMessage);
      }

      const info = (await res.json()) as {
        preview_png_base64: string;
        width: number;
        height: number;
        format: string;
        size_bytes: number;
        limit_bytes: number;
        within_limits: boolean;
      };

      imageLogger.log({
        slotLabel: label,
        role,
        filename: file.name,
        width: info.width,
        height: info.height,
        format: info.format,
        sizeBytes: info.size_bytes,
        limitBytes: info.limit_bytes,
        withinLimits: info.within_limits,
        message: info.within_limits
          ? 'Imagen optimizada para formato LVGL.'
          : 'Advertencia: El archivo resultante supera el límite recomendado.',
        level: info.within_limits ? 'info' : 'warn',
      });

      setImageFile(field, file);
      setImageAssignment({
        role,
        questionUid,
        answerUid,
        fit: currentFit,
        file_field: field,
        preview_b64: info.preview_png_base64,
        info: {
          width: info.width,
          height: info.height,
          format: info.format,
          size_bytes: info.size_bytes,
          limit_bytes: info.limit_bytes,
          within_limits: info.within_limits,
        },
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setUploadErrors((prev) => ({ ...prev, [field]: msg }));
    } finally {
      setUploadingField(null);
    }
  };

  const handleFitChange = async (slot: SlotConfig, fit: 'contain' | 'cover') => {
    const existing = imageAssignments.find((a) => a.file_field === slot.file_field);
    if (!existing) return;
    setImageAssignment({ ...existing, fit });

    const file = imageFiles[slot.file_field];
    if (file) {
      await handleFileChange(slot, file);
    }
  };

  const handleRemove = (slot: SlotConfig) => {
    removeImageAssignment(slot.file_field);
    removeImageFile(slot.file_field);
    const input = fileInputRefs.current[slot.file_field];
    if (input) input.value = '';
    imageLogger.log({
      slotLabel: slot.label,
      role: slot.role,
      message: 'Recurso gráfico eliminado del proyecto.',
      level: 'info',
    });
  };

  const renderSlot = (slot: SlotConfig) => {
    const assignment = imageAssignments.find((a) => a.file_field === slot.file_field);
    const uploading = uploadingField === slot.file_field;
    const error = uploadErrors[slot.file_field];
    const hasOriginalFile = Boolean(imageFiles[slot.file_field]);
    const isDragOver = dragOverField === slot.file_field;

    return (
      <div
        key={slot.file_field}
        className={`${styles.slotCard} ${isDragOver ? styles.slotDragOver : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverField(slot.file_field);
        }}
        onDragLeave={() => {
          setDragOverField((current) => (current === slot.file_field ? null : current));
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragOverField(null);
          const droppedFile = e.dataTransfer.files?.[0];
          if (droppedFile) {
            void handleFileChange(slot, droppedFile);
          }
        }}
      >
        <div className={styles.slotHead}>
          <span className={styles.slotTitle} title={slot.label}>
            {slot.label}
          </span>

          {assignment ? (
            <span className={styles.statusReady}>
              <CheckCircleIcon size={14} />
              <span>Asignada</span>
            </span>
          ) : (
            !uploading && <span className={styles.statusEmpty}>Sin asignar</span>
          )}
        </div>

        <div
          role="button"
          tabIndex={0}
          aria-label={`Seleccionar o arrastrar imagen para ${slot.label}`}
          onClick={() => fileInputRefs.current[slot.file_field]?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRefs.current[slot.file_field]?.click();
            }
          }}
          className={styles.dropzone}
        >
          {assignment?.preview_b64 ? (
            <img
              src={`data:image/png;base64,${assignment.preview_b64}`}
              alt={slot.label}
              className={`${styles.previewImg} ${
                assignment.fit === 'cover' ? styles.fitCover : styles.fitContain
              }`}
            />
          ) : (
            <div className={styles.dropPrompt}>
              <ImageUploadIcon size={26} />
              <p className={styles.dropMain}>Seleccionar o arrastrar imagen</p>
              <p className={styles.dropHint}>
                {slot.isSquare
                  ? 'Formato recomendado: proporción cuadrada (1:1)'
                  : 'Formato recomendado: proporción vertical (280×456 px)'}
              </p>
            </div>
          )}

          {uploading && <div className={styles.overlay}>Optimizando imagen…</div>}
        </div>

        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={uploading}
          ref={(el) => {
            fileInputRefs.current[slot.file_field] = el;
          }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFileChange(slot, file);
          }}
          className={styles.hiddenInput}
        />

        {error && (
          <p className={styles.errorBox}>
            <AlertTriangleIcon size={14} />
            <span>{error}</span>
          </p>
        )}

        {assignment && !hasOriginalFile && (
          <div className={styles.reuploadBox}>
            <span>Archivo original no disponible en memoria tras recargar la sesión.</span>
            <button
              type="button"
              onClick={() => fileInputRefs.current[slot.file_field]?.click()}
              className={styles.reuploadBtn}
            >
              Volver a cargar archivo
            </button>
          </div>
        )}

        <div className={styles.slotActions}>
          {slot.role === 'answer_icon' && (
            <select
              value={assignment?.fit ?? 'contain'}
              onChange={(e) => void handleFitChange(slot, e.target.value as 'contain' | 'cover')}
              className={styles.fitSelect}
              aria-label="Modo de ajuste de imagen"
            >
              <option value="contain">Ajustar completa</option>
              <option value="cover">Rellenar marco</option>
            </select>
          )}

          <div className={styles.actionLinks}>
            <button
              type="button"
              onClick={() => fileInputRefs.current[slot.file_field]?.click()}
              disabled={uploading}
              className={styles.linkPrimary}
            >
              {assignment ? 'Reemplazar' : 'Subir archivo'}
            </button>

            {assignment && (
              <button
                type="button"
                onClick={() => handleRemove(slot)}
                className={styles.linkDanger}
              >
                Eliminar
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h2 className={styles.title}>Recursos gráficos del dispositivo</h2>
        <p className={styles.subtitle}>
          Asigna imágenes opcionales para las pantallas de bienvenida, cierre e íconos de cada respuesta.
        </p>
      </div>

      <section className={styles.section}>
        <h3 className={styles.sectionLabel}>Pantallas del sistema</h3>
        <div className={styles.questionGroup}>
          <div className={styles.gridTwo}>
            {renderSlot({
              role: 'welcome',
              label: 'Pantalla de inicio',
              file_field: 'img_welcome',
              isSquare: false,
            })}
            {renderSlot({
              role: 'end',
              label: 'Pantalla de cierre',
              file_field: 'img_end',
              isSquare: false,
            })}
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <h3 className={styles.sectionLabel}>Íconos por opción de respuesta</h3>

        {questionnaire.questions.map((q, qi) => {
          const qNumber = qi + 1;
          const questionTitle = q.text.trim()
            ? `Pregunta ${qNumber} · ${q.text}`
            : `Pregunta ${qNumber} · Sin enunciado`;

          return (
            <div key={q.uid} className={styles.questionGroup}>
              <h4 className={styles.questionGroupTitle}>
                <span className={styles.badgeNum}>{qNumber}</span>
                <span>{questionTitle}</span>
              </h4>

              <div className={styles.gridTwo}>
                {q.answers.map((ans, ai) =>
                  renderSlot({
                    role: 'answer_icon',
                    questionUid: q.uid,
                    answerUid: ans.uid,
                    label: ans.label.trim() || `Opción ${ai + 1}`,
                    file_field: `img_ans_${ans.uid}`,
                    isSquare: true,
                  }),
                )}
              </div>
            </div>
          );
        })}
      </section>

      <details className={styles.logsBox}>
        <summary className={styles.logsSummary}>
          <span>Registro técnico de conversión LVGL</span>
          <ChevronDownIcon size={16} />
        </summary>

        <div className={styles.logsBody}>
          <div className={styles.logsHead}>
            <span>Diagnóstico de dimensiones y peso binario de imágenes procesadas.</span>
            {logs.length > 0 && (
              <button
                type="button"
                onClick={() => imageLogger.clear()}
                className={styles.linkPrimary}
              >
                Limpiar registro
              </button>
            )}
          </div>

          {logs.length === 0 ? (
            <p className={styles.dropHint}>Sin conversiones registradas en esta sesión.</p>
          ) : (
            <div className={styles.logList}>
              {logs.map((log) => (
                <div
                  key={log.id}
                  className={`${styles.logEntry} ${
                    log.level === 'error'
                      ? styles.logEntryError
                      : log.level === 'warn'
                        ? styles.logEntryWarn
                        : ''
                  }`}
                >
                  <div className={styles.logMeta}>
                    <span>
                      [{log.timestamp}] {log.slotLabel} ({log.role})
                    </span>
                    <span>{log.format ?? 'N/A'}</span>
                  </div>
                  <p className={styles.logMsg}>{log.message}</p>
                  {log.sizeBytes !== undefined && (
                    <p className={styles.logMsg}>
                      Resolución: {log.width}×{log.height} px · Tamaño:{' '}
                      {Math.round(log.sizeBytes / 1024)} KB /{' '}
                      {Math.round((log.limitBytes ?? 0) / 1024)} KB máx.
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </details>
    </div>
  );
}