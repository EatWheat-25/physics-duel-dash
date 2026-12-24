import type { QuestionLevel, QuestionSubject } from '@/types/questions'

/** Every level a question can have. M1 and S1 are Maths only. */
export const QUESTION_LEVELS: QuestionLevel[] = ['A1', 'A2', 'M1', 'S1']

export const isQuestionLevel = (value: unknown): value is QuestionLevel =>
  typeof value === 'string' && (QUESTION_LEVELS as string[]).includes(value)

export const levelsForSubject = (subject: QuestionSubject | string | null | undefined): QuestionLevel[] =>
  subject === 'math' ? QUESTION_LEVELS : ['A1', 'A2']

/** Short name shown to players, e.g. "Mechanics (M1)". */
export const levelLabel = (level: string): string =>
  level === 'M1' ? 'Mechanics (M1)' : level === 'S1' ? 'Statistics (S1)' : level === 'Both' ? 'AS + A2' : level
