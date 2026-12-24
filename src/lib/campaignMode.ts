import type { QuestionSubject } from '@/types/questions'
import { isQuestionLevel, levelLabel } from '@/lib/levels'

export type CampaignLevel = 'A1' | 'A2' | 'M1' | 'S1'
export type CampaignTopicKind = 'chapter' | 'topicTag'

export interface CampaignTopicOption {
  kind: CampaignTopicKind
  value: string
  label: string
}

export interface CampaignSelectionState {
  mode: 'campaign'
  subject: QuestionSubject
  level: CampaignLevel
  topicKind: CampaignTopicKind
  topicValue: string
  topicLabel: string
  topicRankPoints?: number
}

export const CAMPAIGN_SUBJECT_LABELS: Record<QuestionSubject, string> = {
  math: 'Mathematics',
  physics: 'Physics',
  chemistry: 'Chemistry',
}

export const CAMPAIGN_LEVEL_LABELS: Record<CampaignLevel, string> = {
  A1: 'A1',
  A2: 'A2',
  M1: levelLabel('M1'),
  S1: levelLabel('S1'),
}

const PHYSICS_CHAPTERS: string[] = [
  'Chapter 1: Physical Quantities',
  'Chapter 2: Kinematics',
  'Chapter 3: Dynamics',
  'Chapter 4: Force Density and Pressure',
  'Chapter 5: Work, Power and Energy',
  'Chapter 6: Deformation of Solids',
  'Chapter 7: Waves',
  'Chapter 8: Superpositions',
  'Chapter 9: Current of Electricity',
  'Chapter 10: DC Circuits',
  'Chapter 11: Nuclear Physics',
]

const CHEMISTRY_CHAPTERS: string[] = [
  'Atomic Structure',
  'Moles & Calculations',
  'Bonding & Structure',
  'States of Matter & Gases',
  'Energetics',
  'Rate of Reaction',
  'Equilibrium',
  'Acids, Bases & pH',
  'Redox & Electrochemistry',
  'Periodicity & Group Chemistry',
  'Organic Basics',
  'Hydrocarbons',
  'Organic Functional Groups',
  'Analytical Techniques',
]

const MATH_A1_CHAPTERS: string[] = [
  'Coordinate geometry',
  'Circular measure',
  'sequence',
  'Binomial',
  'quadratics',
  'Trignometry',
  'Functions',
  'Differenciation',
  'Integeration',
]

const MATH_A2_CHAPTERS: string[] = [
  'Algebra',
  'Binomial',
  'Logarithmic and Exponential Functions',
  'Trigonometry',
  'Differentiation',
  'Integration',
  'Differential Equations',
  'Numerical Solutions',
  'Vectors',
  'Complex Numbers',
]

const MATH_M1_CHAPTERS: string[] = [
  'M1: Forces and equilibrium',
  'M1: Kinematics of motion in a straight line',
  'M1: Momentum',
  "M1: Newton's laws of motion",
  'M1: Energy, work and power',
]

const MATH_S1_CHAPTERS: string[] = [
  'S1: Representation of data',
  'S1: Permutations and combinations',
  'S1: Probability',
  'S1: Discrete random variables',
  'S1: The normal distribution',
]

export const getCampaignFallbackTopics = (
  subject: QuestionSubject,
  level: CampaignLevel
): CampaignTopicOption[] => {
  const chapters =
    subject === 'math'
      ? { A1: MATH_A1_CHAPTERS, A2: MATH_A2_CHAPTERS, M1: MATH_M1_CHAPTERS, S1: MATH_S1_CHAPTERS }[level]
      : subject === 'chemistry'
        ? CHEMISTRY_CHAPTERS
        : PHYSICS_CHAPTERS

  return chapters.map((chapter) => ({
    kind: 'chapter',
    value: chapter,
    label: chapter,
  }))
}

export const normalizeCampaignTopicValue = (value: string) => value.trim()

export const isCampaignSelectionState = (value: unknown): value is CampaignSelectionState => {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<CampaignSelectionState>
  return (
    candidate.mode === 'campaign' &&
    (candidate.subject === 'math' || candidate.subject === 'physics' || candidate.subject === 'chemistry') &&
    isQuestionLevel(candidate.level) &&
    (candidate.topicKind === 'chapter' || candidate.topicKind === 'topicTag') &&
    typeof candidate.topicValue === 'string' &&
    candidate.topicValue.trim().length > 0 &&
    typeof candidate.topicLabel === 'string' &&
    candidate.topicLabel.trim().length > 0
  )
}

export const getCampaignSummaryLabel = (selection: CampaignSelectionState) => {
  const subjectLabel = CAMPAIGN_SUBJECT_LABELS[selection.subject]
  return `${subjectLabel} ${selection.level} - ${selection.topicLabel}`
}
