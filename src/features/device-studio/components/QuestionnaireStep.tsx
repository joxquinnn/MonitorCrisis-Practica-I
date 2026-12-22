import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { useStudioStore } from '../context/StudioContext';
import type { ApiSpec, RiskLevel, ValidationError } from '../types/types';
import { STUDIO_API_BASE, getExportableQuestionnaire } from '../utils/studio.utils';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  CloseIcon,
  PlusIcon,
} from './StudioIcons';
import styles from './QuestionnaireStep.module.css';

function useDebounce<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

const RISK_OPTIONS: ReadonlyArray<{ value: RiskLevel; label: string; description: string }> = [
  { value: 0, label: 'Ninguno', description: 'Respuesta neutral o positiva' },
  { value: 1, label: 'Bajo', description: 'Leve molestia o incomodidad' },
  { value: 2, label: 'Medio', description: 'Malestar evidente o dolor' },
  { value: 3, label: 'Alto', description: 'Situación crítica o solicitud de ayuda' },
];

export function QuestionnaireStep({ spec }: { spec: ApiSpec | null }): ReactElement {
  const {
    questionnaire,
    updateQuestion,
    addQuestion,
    removeQuestion,
    updateAnswer,
    addAnswer,
    removeAnswer,
  } = useStudioStore();

  const [errors, setErrors] = useState<ValidationError[]>([]);
  const [validating, setValidating] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  const debouncedQ = useDebounce(questionnaire, 600);
  const exportableQ = useMemo(() => getExportableQuestionnaire(debouncedQ), [debouncedQ]);

  useEffect(() => {
    const controller = new AbortController();

    fetch(`${STUDIO_API_BASE}/api/questionnaire/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(exportableQ),
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ errors?: ValidationError[] }>;
      })
      .then((data) => {
        setErrors(data.errors ?? []);
        setApiError(null);
        setValidating(false);
      })
      .catch((err: unknown) => {
        if ((err as Error).name !== 'AbortError') {
          setApiError('No se pudo validar el cuestionario con el servidor generador.');
          setValidating(false);
        }
      });

    return () => {
      controller.abort();
      setValidating(true);
    };
  }, [exportableQ]);

  const errorsFor = (path: string) => errors.filter((e) => e.path.startsWith(path));
  const textMax = spec?.text_max_len ?? 66;
  const labelMax = spec?.label_max_len ?? 18;
  const totalQuestions = questionnaire.questions.length;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Estructura del cuestionario</h2>
          <p className={styles.subtitle}>
            Define las preguntas, opciones de respuesta y niveles de riesgo clínico para el dispositivo.
          </p>
        </div>

        <div>
          {validating && <span className={styles.badgeNeutral}>Validando estructura…</span>}
          {!validating && !apiError && errors.length === 0 && (
            <span className={styles.badgeOk}>
              <CheckCircleIcon size={16} />
              <span>Cuestionario válido</span>
            </span>
          )}
          {!validating && errors.length > 0 && (
            <span className={styles.badgeWarn}>
              <AlertTriangleIcon size={16} />
              <span>
                {errors.length} {errors.length === 1 ? 'observación' : 'observaciones'}
              </span>
            </span>
          )}
        </div>
      </div>

      {apiError && (
        <div className={styles.apiError} role="alert">
          <AlertTriangleIcon size={16} />
          <span>{apiError}</span>
        </div>
      )}

      <div className={styles.questionList}>
        {questionnaire.questions.map((q, qi) => {
          const qNumber = qi + 1;
          const qErrors = errorsFor(`questions[${qi}]`);
          const otherQuestions = questionnaire.questions.filter((other) => other.uid !== q.uid);
          const isConfirmingDelete = confirmDeleteUid === q.uid;

          return (
            <article
              key={q.uid}
              className={`${styles.questionCard} ${qErrors.length > 0 ? styles.questionCardError : ''}`}
            >
              <div className={styles.questionTop}>
                <div className={styles.questionIdentity}>
                  <span className={styles.questionNumber}>{qNumber}</span>
                  <h3 className={styles.questionTitle}>Pregunta {qNumber}</h3>
                </div>

                {totalQuestions > 1 &&
                  (!isConfirmingDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteUid(q.uid)}
                      className={styles.removeBtn}
                      aria-label={`Eliminar pregunta ${qNumber}`}
                    >
                      <CloseIcon size={14} />
                      <span>Eliminar</span>
                    </button>
                  ) : (
                    <div className={styles.confirmGroup}>
                      <button
                        type="button"
                        onClick={() => {
                          removeQuestion(q.uid);
                          setConfirmDeleteUid(null);
                        }}
                        className={styles.confirmRemoveBtn}
                      >
                        Confirmar eliminación
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteUid(null)}
                        className={styles.cancelRemoveBtn}
                      >
                        Cancelar
                      </button>
                    </div>
                  ))}
              </div>

              <div className={styles.fieldGroup}>
                <div className={styles.labelRow}>
                  <label htmlFor={`q-text-${q.uid}`} className={styles.primaryLabel}>
                    Texto en pantalla
                  </label>
                  <span className={styles.counter}>
                    {q.text.length} / {textMax} caracteres
                  </span>
                </div>
                <input
                  id={`q-text-${q.uid}`}
                  type="text"
                  value={q.text}
                  maxLength={textMax}
                  onChange={(e) => updateQuestion(q.uid, { text: e.target.value })}
                  className={styles.input}
                  placeholder="Escribe el enunciado de la pregunta"
                />
              </div>

              <details className={styles.detailsBox}>
                <summary className={styles.summary}>
                  <span>Configuración condicional avanzada</span>
                  <ChevronDownIcon size={15} />
                </summary>
                <div className={styles.detailsBody}>
                  <label className={styles.checkLabel}>
                    <input
                      type="checkbox"
                      checked={q.trigger ?? false}
                      onChange={(e) => updateQuestion(q.uid, { trigger: e.target.checked })}
                      className={styles.checkbox}
                    />
                    <span>
                      <span className={styles.checkTitle}>Pregunta activada por evento (trigger)</span>
                      <span className={styles.checkDesc}>
                        Se despliega únicamente bajo una condición de alerta en el firmware, fuera del flujo secuencial estándar.
                      </span>
                    </span>
                  </label>
                </div>
              </details>

              {qErrors
                .filter((e) => !e.path.includes('answers'))
                .map((e, ei) => (
                  <p key={ei} className={styles.errorLine}>
                    <AlertTriangleIcon size={14} />
                    <span>{e.message}</span>
                  </p>
                ))}

              <div className={styles.answersHeader}>
                <span className={styles.sectionLabel}>
                  Opciones de respuesta ({q.answers.length} de 4)
                </span>
                <span className={styles.answersHint}>Mínimo 2 · Máximo 4</span>
              </div>

              <div className={styles.answersList}>
                {q.answers.map((ans, ai) => {
                  const aErrors = errorsFor(`questions[${qi}].answers[${ai}]`);
                  const selectedBlockUids = ans.blockQuestionUids ?? [];

                  return (
                    <div
                      key={ans.uid}
                      className={`${styles.answerCard} ${aErrors.length > 0 ? styles.answerCardError : ''}`}
                    >
                      <div className={styles.answerCardHead}>
                        <span className={styles.sectionLabel}>Opción {ai + 1}</span>
                        {q.answers.length > 2 && (
                          <button
                            type="button"
                            onClick={() => removeAnswer(q.uid, ans.uid)}
                            className={styles.removeBtn}
                            aria-label={`Eliminar opción ${ai + 1}`}
                          >
                            <CloseIcon size={14} />
                            <span>Quitar opción</span>
                          </button>
                        )}
                      </div>

                      <div className={styles.answerTop}>
                        <div className={styles.fieldGroup}>
                          <div className={styles.labelRow}>
                            <label htmlFor={`ans-label-${ans.uid}`} className={styles.label}>
                              Etiqueta del botón
                            </label>
                            <span className={styles.counter}>
                              {ans.label.length} / {labelMax}
                            </span>
                          </div>
                          <input
                            id={`ans-label-${ans.uid}`}
                            type="text"
                            value={ans.label}
                            maxLength={labelMax}
                            onChange={(e) =>
                              updateAnswer(q.uid, ans.uid, { label: e.target.value })
                            }
                            className={styles.input}
                            placeholder="Etiqueta breve"
                          />
                        </div>

                        <div className={styles.fieldGroup}>
                          <label htmlFor={`ans-risk-${ans.uid}`} className={styles.label}>
                            Nivel de riesgo asociado
                          </label>
                          <select
                            id={`ans-risk-${ans.uid}`}
                            value={ans.risk}
                            onChange={(e) =>
                              updateAnswer(q.uid, ans.uid, {
                                risk: parseInt(e.target.value, 10) as RiskLevel,
                              })
                            }
                            className={styles.select}
                          >
                            {RISK_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label} — {opt.description}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className={styles.blocksSection}>
                        <span className={styles.label}>Omitir preguntas posteriores al seleccionar:</span>
                        <p className={styles.hint}>
                          Selecciona las preguntas que deben excluirse del flujo si el usuario elige esta opción.
                        </p>

                        {otherQuestions.length === 0 ? (
                          <p className={styles.hint}>Agrega más preguntas para habilitar saltos condicionales.</p>
                        ) : (
                          <div className={styles.blockChips}>
                            {otherQuestions.map((oq) => {
                              const oqIndex = questionnaire.questions.findIndex((x) => x.uid === oq.uid);
                              const isSelected = selectedBlockUids.includes(oq.uid);
                              const preview = oq.text.trim()
                                ? oq.text.length > 32
                                  ? `${oq.text.slice(0, 32)}…`
                                  : oq.text
                                : 'Sin enunciado';

                              return (
                                <button
                                  key={oq.uid}
                                  type="button"
                                  onClick={() => {
                                    const nextUids = isSelected
                                      ? selectedBlockUids.filter((uid) => uid !== oq.uid)
                                      : [...selectedBlockUids, oq.uid];
                                    updateAnswer(q.uid, ans.uid, { blockQuestionUids: nextUids });
                                  }}
                                  className={`${styles.blockChip} ${
                                    isSelected ? styles.blockChipSelected : ''
                                  }`}
                                >
                                  {isSelected ? 'Omitir: ' : ''}Pregunta {oqIndex + 1} · {preview}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className={styles.flagsGrid}>
                        <label className={styles.flagItem}>
                          <input
                            type="checkbox"
                            checked={ans.ends_session ?? false}
                            onChange={(e) =>
                              updateAnswer(q.uid, ans.uid, {
                                ends_session: e.target.checked || undefined,
                              })
                            }
                            className={styles.checkbox}
                          />
                          <span>
                            <span className={styles.checkTitle}>Finaliza la sesión</span>
                            <span className={styles.checkDesc}>
                              Cierra el cuestionario tras registrar esta respuesta.
                            </span>
                          </span>
                        </label>

                        <label className={styles.flagItem}>
                          <input
                            type="checkbox"
                            checked={ans.notify ?? false}
                            onChange={(e) =>
                              updateAnswer(q.uid, ans.uid, {
                                notify: e.target.checked || undefined,
                              })
                            }
                            className={styles.checkbox}
                          />
                          <span>
                            <span className={styles.checkTitle}>Emitir notificación clínica</span>
                            <span className={styles.checkDesc}>
                              Genera una alerta inmediata al tutor o responsable.
                            </span>
                          </span>
                        </label>

                        <label className={styles.flagItem}>
                          <input
                            type="checkbox"
                            checked={ans.declines ?? false}
                            onChange={(e) =>
                              updateAnswer(q.uid, ans.uid, {
                                declines: e.target.checked || undefined,
                              })
                            }
                            className={styles.checkbox}
                          />
                          <span>
                            <span className={styles.checkTitle}>Registra rechazo</span>
                            <span className={styles.checkDesc}>
                              Indica que el usuario declina continuar el cuestionario.
                            </span>
                          </span>
                        </label>

                        <label className={styles.flagItem}>
                          <input
                            type="checkbox"
                            checked={ans.exit ?? false}
                            onChange={(e) =>
                              updateAnswer(q.uid, ans.uid, {
                                exit: e.target.checked || undefined,
                              })
                            }
                            className={styles.checkbox}
                          />
                          <span>
                            <span className={styles.checkTitle}>Salir de la vista</span>
                            <span className={styles.checkDesc}>
                              Retorna el dispositivo a la pantalla de reposo.
                            </span>
                          </span>
                        </label>
                      </div>

                      {aErrors.map((e, ei) => (
                        <p key={ei} className={styles.errorLine}>
                          <AlertTriangleIcon size={14} />
                          <span>{e.message}</span>
                        </p>
                      ))}
                    </div>
                  );
                })}
              </div>

              {q.answers.length < 4 && (
                <button
                  type="button"
                  onClick={() => addAnswer(q.uid)}
                  className={styles.addAnswerBtn}
                >
                  <PlusIcon size={15} />
                  <span>Agregar opción de respuesta</span>
                </button>
              )}
            </article>
          );
        })}
      </div>

      <button type="button" onClick={addQuestion} className={styles.addQuestionBtn}>
        <PlusIcon size={18} />
        <span>Agregar pregunta</span>
      </button>
    </div>
  );
}