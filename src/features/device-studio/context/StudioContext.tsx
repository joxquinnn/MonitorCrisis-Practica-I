import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import type {
  AnswerItem,
  ImageAssignment,
  QuestionItem,
  QuestionnaireState,
  ThemeData,
} from '../types/types';
import {
  DEFAULT_THEME,
  createInitialAnswer,
  createInitialQuestion,
  normalizeImportedQuestionnaire,
  recalculateAnswerSlugs,
} from '../utils/studio.utils';

const STORAGE_KEY = 'vigia_device_studio_v1';

interface PersistedStudioState {
  questionnaire: QuestionnaireState;
  theme: ThemeData;
  imageAssignments: ImageAssignment[];
}

interface StudioContextValue {
  questionnaire: QuestionnaireState;
  theme: ThemeData;
  imageAssignments: ImageAssignment[];
  imageFiles: Record<string, File>;
  addQuestion: () => void;
  updateQuestion: (uid: string, patch: Partial<Omit<QuestionItem, 'uid' | 'answers'>>) => void;
  removeQuestion: (uid: string) => void;
  addAnswer: (questionUid: string) => void;
  updateAnswer: (
    questionUid: string,
    answerUid: string,
    patch: Partial<Omit<AnswerItem, 'uid'>>,
  ) => void;
  removeAnswer: (questionUid: string, answerUid: string) => void;
  setTheme: (theme: ThemeData) => void;
  setImageAssignment: (assignment: ImageAssignment) => void;
  removeImageAssignment: (fileField: string) => void;
  setImageFile: (fileField: string, file: File) => void;
  removeImageFile: (fileField: string) => void;
  exportProject: () => string;
  importProject: (rawJson: string) => void;
  resetAll: () => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

function normalizeTheme(patch?: unknown): ThemeData {
  const result: ThemeData = { ...DEFAULT_THEME, schema_version: 1 };
  if (!patch || typeof patch !== 'object') return result;

  for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
    if (key === 'schema_version') {
      result.schema_version = 1;
    } else if (typeof value === 'string') {
      if (key === 'mode') {
        result.mode = value === 'light' ? 'light' : 'dark';
      } else {
        result[key] = value;
      }
    }
  }

  return result;
}

function loadInitialState(): PersistedStudioState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<PersistedStudioState>;
      if (
        parsed.questionnaire &&
        Array.isArray(parsed.questionnaire.questions) &&
        parsed.questionnaire.questions.length > 0
      ) {
        return {
          questionnaire: parsed.questionnaire,
          theme: normalizeTheme(parsed.theme),
          imageAssignments: Array.isArray(parsed.imageAssignments)
            ? parsed.imageAssignments
            : [],
        };
      }
    }
  } catch {
    // Si el almacenamiento local está corrupto, se inicia con valores limpios.
  }

  return {
    questionnaire: {
      schema_version: 2,
      questions: [createInitialQuestion()],
    },
    theme: { ...DEFAULT_THEME, schema_version: 1 },
    imageAssignments: [],
  };
}

export function StudioProvider({ children }: { children: ReactNode }): ReactElement {
  const [initial] = useState(loadInitialState);
  const [questionnaire, setQuestionnaire] = useState<QuestionnaireState>(initial.questionnaire);
  const [theme, setTheme] = useState<ThemeData>(initial.theme);
  const [imageAssignments, setImageAssignments] = useState<ImageAssignment[]>(
    initial.imageAssignments,
  );
  const [imageFiles, setImageFiles] = useState<Record<string, File>>({});

  useEffect(() => {
    try {
      const serializableAssignments = imageAssignments.map((a) => ({
        role: a.role,
        questionUid: a.questionUid,
        answerUid: a.answerUid,
        question_id: a.question_id,
        answer_id: a.answer_id,
        fit: a.fit,
        file_field: a.file_field,
        info: a.info,
      }));
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          questionnaire,
          theme,
          imageAssignments: serializableAssignments,
        }),
      );
    } catch {
      // Ignora errores de cuota de almacenamiento.
    }
  }, [questionnaire, theme, imageAssignments]);

  const addQuestion = useCallback(() => {
    setQuestionnaire((prev) => ({
      ...prev,
      questions: [...prev.questions, createInitialQuestion()],
    }));
  }, []);

  const updateQuestion = useCallback(
    (uid: string, patch: Partial<Omit<QuestionItem, 'uid' | 'answers'>>) => {
      setQuestionnaire((prev) => ({
        ...prev,
        questions: prev.questions.map((q) => (q.uid === uid ? { ...q, ...patch } : q)),
      }));
    },
    [],
  );

  const removeQuestion = useCallback((uid: string) => {
    setQuestionnaire((prev) => {
      if (prev.questions.length <= 1) return prev;
      const filtered = prev.questions
        .filter((q) => q.uid !== uid)
        .map((q) => ({
          ...q,
          answers: q.answers.map((ans) =>
            ans.blockQuestionUids
              ? { ...ans, blockQuestionUids: ans.blockQuestionUids.filter((b) => b !== uid) }
              : ans,
          ),
        }));
      return { ...prev, questions: filtered };
    });
    setImageAssignments((prev) => prev.filter((a) => a.questionUid !== uid));
  }, []);

  const addAnswer = useCallback((questionUid: string) => {
    setQuestionnaire((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => {
        if (q.uid !== questionUid || q.answers.length >= 4) return q;
        const nextAnswers = recalculateAnswerSlugs([
          ...q.answers,
          createInitialAnswer(q.answers.length),
        ]);
        return { ...q, answers: nextAnswers };
      }),
    }));
  }, []);

  const updateAnswer = useCallback(
    (questionUid: string, answerUid: string, patch: Partial<Omit<AnswerItem, 'uid'>>) => {
      setQuestionnaire((prev) => ({
        ...prev,
        questions: prev.questions.map((q) => {
          if (q.uid !== questionUid) return q;
          const updated = q.answers.map((ans) =>
            ans.uid === answerUid ? { ...ans, ...patch } : ans,
          );
          return { ...q, answers: recalculateAnswerSlugs(updated) };
        }),
      }));
    },
    [],
  );

  const removeAnswer = useCallback((questionUid: string, answerUid: string) => {
    setQuestionnaire((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => {
        if (q.uid !== questionUid || q.answers.length <= 2) return q;
        const filtered = recalculateAnswerSlugs(
          q.answers.filter((ans) => ans.uid !== answerUid),
        );
        return { ...q, answers: filtered };
      }),
    }));
    setImageAssignments((prev) => prev.filter((a) => a.answerUid !== answerUid));
  }, []);

  const setImageAssignment = useCallback((assignment: ImageAssignment) => {
    setImageAssignments((prev) => {
      const idx = prev.findIndex((a) => a.file_field === assignment.file_field);
      if (idx === -1) return [...prev, assignment];
      const copy = [...prev];
      copy[idx] = assignment;
      return copy;
    });
  }, []);

  const removeImageAssignment = useCallback((fileField: string) => {
    setImageAssignments((prev) => prev.filter((a) => a.file_field !== fileField));
  }, []);

  const setImageFile = useCallback((fileField: string, file: File) => {
    setImageFiles((prev) => ({ ...prev, [fileField]: file }));
  }, []);

  const removeImageFile = useCallback((fileField: string) => {
    setImageFiles((prev) => {
      const copy = { ...prev };
      delete copy[fileField];
      return copy;
    });
  }, []);

  const exportProject = useCallback((): string => {
    const cleanAssignments = imageAssignments.map((a) => ({
      role: a.role,
      questionUid: a.questionUid,
      answerUid: a.answerUid,
      question_id: a.question_id,
      answer_id: a.answer_id,
      fit: a.fit,
      file_field: a.file_field,
    }));

    return JSON.stringify(
      {
        schema_version: 2,
        questionnaire,
        theme: { ...theme, schema_version: 1 },
        imageAssignments: cleanAssignments,
      },
      null,
      2,
    );
  }, [questionnaire, theme, imageAssignments]);

  const importProject = useCallback((rawJson: string) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      throw new Error('El archivo seleccionado no tiene un formato JSON válido.');
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Estructura de archivo no reconocida.');
    }

    const obj = parsed as {
      questionnaire?: unknown;
      questions?: unknown;
      theme?: unknown;
      imageAssignments?: ImageAssignment[];
    };

    const qSource = obj.questionnaire ?? (obj.questions ? obj : null);
    if (!qSource) {
      throw new Error('El archivo JSON no contiene preguntas configuradas.');
    }

    const normalizedQ = normalizeImportedQuestionnaire(qSource);
    setQuestionnaire(normalizedQ);

    if (obj.theme && typeof obj.theme === 'object') {
      setTheme(normalizeTheme(obj.theme));
    }

    if (Array.isArray(obj.imageAssignments)) {
      setImageAssignments(obj.imageAssignments);
    } else {
      setImageAssignments([]);
    }

    setImageFiles({});
  }, []);

  const resetAll = useCallback(() => {
    setQuestionnaire({
      schema_version: 2,
      questions: [createInitialQuestion()],
    });
    setTheme({ ...DEFAULT_THEME, schema_version: 1 });
    setImageAssignments([]);
    setImageFiles({});
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  return (
    <StudioContext.Provider
      value={{
        questionnaire,
        theme,
        imageAssignments,
        imageFiles,
        addQuestion,
        updateQuestion,
        removeQuestion,
        addAnswer,
        updateAnswer,
        removeAnswer,
        setTheme,
        setImageAssignment,
        removeImageAssignment,
        setImageFile,
        removeImageFile,
        exportProject,
        importProject,
        resetAll,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
}

export function useStudioStore(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) {
    throw new Error('useStudioStore debe utilizarse dentro de StudioProvider.');
  }
  return ctx;
}