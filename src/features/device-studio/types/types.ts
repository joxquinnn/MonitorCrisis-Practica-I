export type RiskLevel = 0 | 1 | 2 | 3;

export interface AnswerItem {
  uid: string;
  id: string;
  label: string;
  risk: RiskLevel;
  blockQuestionUids?: string[];
  ends_session?: boolean;
  notify?: boolean;
  declines?: boolean;
  exit?: boolean;
}

export interface QuestionItem {
  uid: string;
  text: string;
  trigger?: boolean;
  answers: AnswerItem[];
}

export interface QuestionnaireState {
  schema_version: number;
  questions: QuestionItem[];
}

export interface ExportableAnswer {
  id: string;
  label: string;
  risk: RiskLevel;
  blocks?: number[];
  ends_session?: boolean;
  notify?: boolean;
  declines?: boolean;
  exit?: boolean;
}

export interface ExportableQuestion {
  id: number;
  text: string;
  trigger?: boolean;
  answers: ExportableAnswer[];
}

export interface ExportableQuestionnaire {
  schema_version: number;
  questions: ExportableQuestion[];
}

export interface ThemeData {
  schema_version?: number;
  name: string;
  mode: 'dark' | 'light';
  bg: string;
  text: string;
  answer: string;
  [key: string]: string | number | undefined;
}

export type ImageRole = 'welcome' | 'end' | 'answer_icon';

export interface ImageInfo {
  width: number;
  height: number;
  format: string;
  size_bytes: number;
  limit_bytes: number;
  within_limits: boolean;
}

export interface ImageAssignment {
  role: ImageRole;
  questionUid?: string;
  answerUid?: string;
  question_id?: number;
  answer_id?: string;
  fit: 'contain' | 'cover';
  file_field: string;
  preview_b64?: string;
  info?: ImageInfo;
}

export interface ValidationError {
  path: string;
  message: string;
}

export interface ApiSpec {
  generator_version?: string;
  lvgl_version?: string;
  text_max_len?: number;
  label_max_len?: number;
  theme_keys?: string[];
  default_theme?: Partial<ThemeData>;
}