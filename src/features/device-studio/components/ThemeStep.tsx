import { useEffect, useState, type ReactElement } from 'react';
import { useStudioStore } from '../context/StudioContext';
import type { ApiSpec, ThemeData, ValidationError } from '../types/types';
import { STUDIO_API_BASE, getContrastColor } from '../utils/studio.utils';
import { AlertTriangleIcon, CheckCircleIcon } from './StudioIcons';
import styles from './ThemeStep.module.css';

function useDebounce<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

const COLOR_LABELS: Record<string, { title: string; hint: string }> = {
  bg: { title: 'Fondo de pantalla', hint: 'Color base de la interfaz del reloj' },
  text: { title: 'Texto principal', hint: 'Color de enunciados e indicadores' },
  answer: { title: 'Botones de respuesta', hint: 'Color de acento para controles táctiles' },
};

export function ThemeStep({ spec }: { spec: ApiSpec | null }): ReactElement {
  const { theme, setTheme, questionnaire } = useStudioStore();
  const [errors, setErrors] = useState<ValidationError[]>([]);
  const [suggestion, setSuggestion] = useState<ThemeData | null>(null);
  const [validating, setValidating] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [selectedQuestionIndex, setSelectedQuestionIndex] = useState(0);

  const debouncedTheme = useDebounce(theme, 500);

  useEffect(() => {
    const controller = new AbortController();

    fetch(`${STUDIO_API_BASE}/api/theme/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...debouncedTheme, schema_version: 1 }),
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{
          ok: boolean;
          errors?: ValidationError[];
          suggestion?: ThemeData | null;
        }>;
      })
      .then((data) => {
        setErrors(data.errors ?? []);
        setSuggestion(data.suggestion ?? null);
        setApiError(null);
        setValidating(false);
      })
      .catch((err: unknown) => {
        if ((err as Error).name !== 'AbortError') {
          setApiError('No se pudo validar el tema visual con el servidor generador.');
          setValidating(false);
        }
      });

    return () => {
      controller.abort();
      setValidating(true);
    };
  }, [debouncedTheme]);

  const colorKeys = spec?.theme_keys ?? ['bg', 'text', 'answer'];
  const errorsFor = (key: string) => errors.filter((e) => e.path === key);

  const safeIndex = Math.min(selectedQuestionIndex, Math.max(0, questionnaire.questions.length - 1));
  const activeQuestion = questionnaire.questions[safeIndex];
  const questionTitle = activeQuestion?.text.trim() || 'Pregunta sin enunciado';

  // Solo muestra las opciones reales configuradas en la pregunta (sin inventar respuestas de relleno)
  const realAnswers = (activeQuestion?.answers ?? []).map(
    (ans, idx) => ans.label.trim() || `Opción ${idx + 1}`,
  );

  const buttonTextColor = getContrastColor(theme.answer ?? '#A8C4A2');

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Tema visual del dispositivo</h2>
          <p className={styles.subtitle}>
            Define la paleta cromática y verifica el contraste de lectura en pantalla.
          </p>
        </div>

        <div>
          {validating && <span className={styles.badgeNeutral}>Validando contraste…</span>}
          {!validating && !apiError && errors.length === 0 && (
            <span className={styles.badgeOk}>
              <CheckCircleIcon size={16} />
              <span>Contraste válido</span>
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

      <div className={styles.layoutGrid}>
        <div className={styles.formColumn}>
          <div className={styles.generalCard}>
            <h3 className={styles.sectionLabel}>Configuración general</h3>
            <div className={styles.twoCols}>
              <div className={styles.fieldGroup}>
                <label htmlFor="theme-name" className={styles.label}>
                  Nombre del tema
                </label>
                <input
                  id="theme-name"
                  type="text"
                  value={theme.name}
                  onChange={(e) => setTheme({ ...theme, name: e.target.value })}
                  className={styles.input}
                  placeholder="Ej. Clínico Oscuro"
                />
                {errorsFor('name').map((e, i) => (
                  <p key={i} className={styles.errorLine}>
                    <AlertTriangleIcon size={14} />
                    <span>{e.message}</span>
                  </p>
                ))}
              </div>

              <div className={styles.fieldGroup}>
                <label htmlFor="theme-mode" className={styles.label}>
                  Modo visual
                </label>
                <select
                  id="theme-mode"
                  value={theme.mode}
                  onChange={(e) =>
                    setTheme({ ...theme, mode: e.target.value as 'dark' | 'light' })
                  }
                  className={styles.select}
                >
                  <option value="dark">Oscuro</option>
                  <option value="light">Claro</option>
                </select>
              </div>
            </div>
          </div>

          <div className={styles.paletteList}>
            <h3 className={styles.sectionLabel}>Tokens de color</h3>

            {colorKeys.map((key) => {
              const rawVal = theme[key];
              const val = typeof rawVal === 'string' ? rawVal : '#000000';
              const keyErrors = errorsFor(key);
              const meta = COLOR_LABELS[key] ?? { title: key, hint: '' };

              return (
                <div key={key} className={styles.colorCard}>
                  <div>
                    <span className={styles.colorTitle}>{meta.title}</span>
                    {meta.hint && <span className={styles.colorHint}>{meta.hint}</span>}
                  </div>

                  <div className={styles.colorControls}>
                    <input
                      type="color"
                      value={val}
                      onChange={(e) =>
                        setTheme({ ...theme, [key]: e.target.value.toUpperCase() })
                      }
                      className={styles.colorPicker}
                      aria-label={`Selector de color para ${meta.title}`}
                    />
                    <input
                      type="text"
                      value={val}
                      pattern="#[0-9A-Fa-f]{6}"
                      maxLength={7}
                      onChange={(e) => {
                        const v = e.target.value.toUpperCase();
                        if (/^#[0-9A-F]{6}$/.test(v)) {
                          setTheme({ ...theme, [key]: v });
                        }
                      }}
                      className={styles.hexInput}
                      aria-label={`Código hexadecimal para ${meta.title}`}
                    />
                    <div
                      className={styles.swatch}
                      style={{ backgroundColor: val }}
                      aria-hidden="true"
                    />
                  </div>

                  {keyErrors.map((e, i) => (
                    <p key={i} className={styles.errorLine}>
                      <AlertTriangleIcon size={14} />
                      <span>{e.message}</span>
                    </p>
                  ))}
                </div>
              );
            })}
          </div>

          {suggestion && errors.length > 0 && (
            <div className={styles.suggestionBox}>
              <p className={styles.suggestionTitle}>
                Ajuste recomendado de accesibilidad (contraste WCAG):
              </p>
              <div className={styles.suggestionDiff}>
                {colorKeys.map((key) => {
                  const original = theme[key];
                  const suggested = suggestion[key];
                  const changed = original !== suggested;
                  return (
                    <span key={key} className={changed ? styles.diffChanged : ''}>
                      {COLOR_LABELS[key]?.title ?? key}: {original}
                      {changed ? ` -> ${suggested}` : ' (sin cambio)'}
                    </span>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setTheme({ ...suggestion, schema_version: 1 })}
                className={styles.applyBtn}
              >
                Aplicar ajuste recomendado
              </button>
            </div>
          )}
        </div>

        <aside className={styles.previewColumn} aria-label="Simulador de pantalla del dispositivo">
          <div className={styles.previewHeader}>
            <span className={styles.previewLabel}>Vista previa en reloj</span>
            {questionnaire.questions.length > 1 && (
              <select
                value={safeIndex}
                onChange={(e) => setSelectedQuestionIndex(parseInt(e.target.value, 10))}
                className={styles.previewSelect}
                aria-label="Seleccionar pregunta a previsualizar"
              >
                {questionnaire.questions.map((q, idx) => (
                  <option key={q.uid} value={idx}>
                    Pregunta {idx + 1}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className={styles.deviceShell}>
            <div className={styles.deviceNotch} aria-hidden="true" />

            <div
              className={styles.deviceScreen}
              style={{ backgroundColor: theme.bg ?? '#1E2622' }}
            >
              <div className={styles.screenProgress}>
                <span
                  className={styles.screenStepText}
                  style={{ color: theme.text ?? '#E6EDE8' }}
                >
                  {safeIndex + 1}/{questionnaire.questions.length}
                </span>
                <div className={styles.screenTrack}>
                  <div
                    className={styles.screenFill}
                    style={{
                      width: `${((safeIndex + 1) / Math.max(1, questionnaire.questions.length)) * 100}%`,
                      backgroundColor: theme.text ?? '#E6EDE8',
                    }}
                  />
                </div>
              </div>

              <p
                className={styles.screenQuestion}
                style={{ color: theme.text ?? '#E6EDE8' }}
              >
                {questionTitle}
              </p>

              <div className={styles.screenGrid}>
                {realAnswers.map((label, idx) => {
                  const isFocused = idx === realAnswers.length - 1;
                  return (
                    <div
                      key={idx}
                      className={styles.screenBtn}
                      style={
                        isFocused
                          ? {
                            backgroundColor: 'transparent',
                            border: `2px solid ${theme.answer ?? '#A8C4A2'}`,
                            color: theme.text ?? '#E6EDE8',
                          }
                          : {
                            backgroundColor: theme.answer ?? '#A8C4A2',
                            color: buttonTextColor,
                          }
                      }
                    >
                      <span className={styles.screenBtnLabel}>{label}</span>
                      {isFocused && (
                        <span
                          className={styles.screenBtnState}
                          style={{ color: theme.text ?? '#E6EDE8' }}
                        >
                          Foco
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className={styles.deviceFooterBar} aria-hidden="true" />
          </div>

          <p className={styles.previewCaption}>
            Resolución física 280×456 px (LVGL 9) con indicador de foco activo en la última opción.
          </p>
        </aside>
      </div>
    </div>
  );
}