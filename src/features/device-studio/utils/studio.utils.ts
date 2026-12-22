import type {
  AnswerItem,
  ExportableAnswer,
  ExportableQuestionnaire,
  QuestionItem,
  QuestionnaireState,
  RiskLevel,
  ThemeData,
} from '../types/types';

const ANSWER_ID_MAX_LEN = 16;

export const STUDIO_API_BASE = (
  (import.meta.env.VITE_STUDIO_API_URL as string | undefined)?.trim() || 'http://localhost:8000'
).replace(/\/+$/, '');

export function createUid(prefix = 'item'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function slugifyLabel(label: string, maxLen = ANSWER_ID_MAX_LEN): string {
  const normalized = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen)
    .replace(/_+$/g, '');
  return normalized || 'opcion';
}

export function recalculateAnswerSlugs(answers: AnswerItem[]): AnswerItem[] {
  const used = new Set<string>();
  return answers.map((ans) => {
    const base = slugifyLabel(ans.label, ANSWER_ID_MAX_LEN);
    let candidate = base;
    let suffix = 2;

    while (used.has(candidate)) {
      const suffixStr = `_${suffix}`;
      const trimmedBase =
        base.slice(0, Math.max(1, ANSWER_ID_MAX_LEN - suffixStr.length)).replace(/_+$/g, '') || 'o';
      candidate = `${trimmedBase}${suffixStr}`;
      suffix += 1;
    }

    used.add(candidate);
    return { ...ans, id: candidate };
  });
}

export function getExportableQuestionnaire(
  questionnaire: QuestionnaireState,
  includeComputedIds = true,
): ExportableQuestionnaire {
  const indexByUid = new Map<string, number>();
  questionnaire.questions.forEach((q, idx) => {
    indexByUid.set(q.uid, idx);
  });

  const questions = questionnaire.questions.map((q, qIdx) => {
    const withSlugs = includeComputedIds ? recalculateAnswerSlugs(q.answers) : q.answers;

    const answers: ExportableAnswer[] = withSlugs.map((ans) => {
      const blocks = (ans.blockQuestionUids ?? [])
        .map((uid) => indexByUid.get(uid))
        .filter((idx): idx is number => idx !== undefined && idx !== qIdx);

      const cleanAns: ExportableAnswer = {
        id: ans.id ? slugifyLabel(ans.id, ANSWER_ID_MAX_LEN) : slugifyLabel(ans.label, ANSWER_ID_MAX_LEN),
        label: ans.label,
        risk: ans.risk,
      };

      if (blocks.length > 0) cleanAns.blocks = blocks;
      if (ans.ends_session) cleanAns.ends_session = true;
      if (ans.notify) cleanAns.notify = true;
      if (ans.declines) cleanAns.declines = true;
      if (ans.exit) cleanAns.exit = true;

      return cleanAns;
    });

    return {
      id: qIdx,
      ...(q.trigger ? { trigger: true } : {}),
      text: q.text,
      answers,
    };
  });

  return {
    schema_version: 2,
    questions,
  };
}

export function createInitialAnswer(index: number): AnswerItem {
  const uid = createUid('ans');
  return {
    uid,
    id: `opcion_${index + 1}`,
    label: '',
    risk: 0,
  };
}

export function createInitialQuestion(): QuestionItem {
  return {
    uid: createUid('q'),
    text: '',
    answers: [createInitialAnswer(0), createInitialAnswer(1)],
  };
}

export const DEFAULT_THEME: ThemeData = {
  schema_version: 1,
  name: 'Clínico Oscuro',
  mode: 'dark',
  bg: '#1E2622',
  text: '#E6EDE8',
  answer: '#A8C4A2',
};

/** Convierte un JSON externo (`preguntas.json` o `proyecto.json`) al estado interno con UIDs. */
export function normalizeImportedQuestionnaire(raw: unknown): QuestionnaireState {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { questions?: unknown }).questions)) {
    throw new Error('El archivo no contiene una lista válida de preguntas.');
  }

  const source = raw as {
    schema_version?: number;
    questions: Array<{
      uid?: string;
      text?: string;
      trigger?: boolean;
      answers?: Array<{
        uid?: string;
        id?: string;
        label?: string;
        risk?: number;
        blocks?: number[];
        blockQuestionUids?: string[];
        ends_session?: boolean;
        notify?: boolean;
        declines?: boolean;
        exit?: boolean;
      }>;
    }>;
  };

  if (source.questions.length === 0) {
    throw new Error('El cuestionario debe contener al menos una pregunta.');
  }

  const uidByIndex = source.questions.map((q) => q.uid || createUid('q'));

  const questions: QuestionItem[] = source.questions.map((q, qIdx) => {
    const rawAnswers =
      Array.isArray(q.answers) && q.answers.length >= 2
        ? q.answers
        : [
            { label: '', risk: 0 },
            { label: '', risk: 0 },
          ];

    const answers: AnswerItem[] = rawAnswers.slice(0, 4).map((ans, aIdx) => {
      const riskVal = [0, 1, 2, 3].includes(Number(ans.risk))
        ? (Number(ans.risk) as RiskLevel)
        : 0;

      let blockQuestionUids = ans.blockQuestionUids;
      if (!blockQuestionUids && Array.isArray(ans.blocks)) {
        blockQuestionUids = ans.blocks
          .map((targetIdx) => uidByIndex[targetIdx])
          .filter((uid): uid is string => Boolean(uid));
      }

      return {
        uid: ans.uid || createUid('ans'),
        id: ans.id
          ? slugifyLabel(ans.id, ANSWER_ID_MAX_LEN)
          : slugifyLabel(ans.label || `opcion_${aIdx + 1}`, ANSWER_ID_MAX_LEN),
        label: String(ans.label ?? ''),
        risk: riskVal,
        ...(blockQuestionUids && blockQuestionUids.length > 0 ? { blockQuestionUids } : {}),
        ...(ans.ends_session ? { ends_session: true } : {}),
        ...(ans.notify ? { notify: true } : {}),
        ...(ans.declines ? { declines: true } : {}),
        ...(ans.exit ? { exit: true } : {}),
      };
    });

    return {
      uid: uidByIndex[qIdx],
      text: String(q.text ?? ''),
      ...(q.trigger ? { trigger: true } : {}),
      answers: recalculateAnswerSlugs(answers),
    };
  });

  return {
    schema_version: 2,
    questions,
  };
}

/** Calcula color de texto accesible sobre un fondo hexadecimal. */
export function getContrastColor(hexColor: string): string {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hexColor)) {
    return '#FFFFFF';
  }
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16) / 255;
  const g = parseInt(hex.substring(2, 4), 16) / 255;
  const b = parseInt(hex.substring(4, 6), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return lum > 0.38 ? '#0F172A' : '#FFFFFF';
}