/** Types shared by the server and the browser. */
import type { LessonVisual } from './visual.ts'

export interface Concept {
  /** Stable across roadmaps, so material and progress carry over. */
  key: string
  title: string
  /** The topic it sits under, used to disambiguate names when writing material. */
  context: string
}

export interface Stop {
  id: string
  title: string
  /** The roadmap topic this stop belongs to; same as title for the topic's main stop. */
  topic: string
  part: { index: number; of: number } | null
  concepts: Concept[]
}

export interface Curriculum {
  slug: string
  title: string
  description: string
  url: string
  stops: Stop[]
}

export type Level = 'beginner' | 'basics' | 'experienced'

// ---------------------------------------------------------------- lessons

export interface QuickCheck {
  question: string
  options: string[]
  answer: number
  why: string
}

export interface LessonCard {
  heading: string
  /** Short markdown. */
  body: string
}

export interface ConceptLesson {
  key: string
  title: string
  /** One sentence the learner should walk away with. */
  gist: string
  cards: LessonCard[]
  check: QuickCheck | null
}

export interface LessonConcept extends ConceptLesson {
  mastery: number | null
  /** True when this was already written for another stop or roadmap. */
  reused: boolean
  /** A picture of it, if there is one yet. The tutor can draw one on request. */
  visual: LessonVisual | null
}

export interface Lesson {
  stop: Stop
  concepts: LessonConcept[]
}

// -------------------------------------------------------------- questions

export const QUESTION_TYPES = [
  'mcq', 'multi_select', 'true_false', 'fill_blank', 'short_answer', 'code', 'voice', 'match', 'order',
] as const
export type QuestionType = (typeof QUESTION_TYPES)[number]

interface QBase { id: string; conceptKey: string; conceptTitle: string; prompt: string; snippet?: string }

export interface CodeTest { call: string; expected: string }

/** What the browser receives: never includes the answer. */
export type Question =
  | (QBase & { type: 'mcq' | 'multi_select'; options: string[] })
  | (QBase & { type: 'true_false' })
  | (QBase & { type: 'fill_blank'; sentence: string; wordBank: string[] })
  | (QBase & { type: 'short_answer' | 'voice' })
  | (QBase & { type: 'code'; language: string; starter: string; tests: CodeTest[] })
  | (QBase & { type: 'match'; left: string[]; right: string[] })
  | (QBase & { type: 'order'; items: string[] })

export interface CodeRun {
  /** False when the language can't run in the browser, or the tests themselves were broken. */
  ran: boolean
  passed: number
  total: number
  output: string
}

export type Answer =
  | { kind: 'skip' }
  | { kind: 'choice'; indexes: number[] }
  | { kind: 'bool'; value: boolean }
  | { kind: 'text'; value: string }
  | { kind: 'code'; value: string; run: CodeRun }
  /** match: right index for each left item. order: item indexes in the chosen order. */
  | { kind: 'sequence'; indexes: number[] }

export interface Grade {
  score: number
  feedback: string
  /** The right answer in readable form, shown when the score is below 1. */
  correct: string
}

export interface ConceptResult { key: string; title: string; score: number; missed: string[] }

export interface Verdict {
  ready: boolean
  score: number
  headline: string
  message: string
  concepts: ConceptResult[]
}

export type AssessmentKind = 'placement' | 'test' | 'retest' | 'spaced'

export interface Assessment {
  id: string
  kind: AssessmentKind
  roadmap: string | null
  stopId: string | null
  questions: { question: Question; answer: Answer | null; grade: Grade | null }[]
  /** Why extra questions were added, if they were. */
  followUp: string | null
  finished: boolean
  verdict: Verdict | null
}

export interface PlacementResult { level: Level; summary: string; skippable: { stopId: string; title: string }[] }

export interface ReviewMaterial {
  intro: string
  items: { key: string; title: string; missed: string; cards: LessonCard[]; check: QuickCheck | null }[]
}

// ---------------------------------------------------------------- projects

export interface Project {
  id: string
  title: string
  brief: string
  steps: string[]
  doneWhen: string[]
  language: string
  starter: string
  stopTitles: string[]
  submission: string
  feedback: { passed: boolean; summary: string; strengths: string[]; improve: string[] } | null
}

// --------------------------------------------------------------- overview

export type StopStatus = 'new' | 'started' | 'review' | 'done' | 'skipped'

export interface StopView extends Stop {
  status: StopStatus
  /** Average mastery of its concepts, 0 to 1. */
  mastery: number
  /** How many of its concepts are already known, from here or another roadmap. */
  known: number
  /** The test whose mistakes are worth reviewing, when the last one didn't go well. */
  reviewId: string | null
}

export interface ProjectSlot { id: string; afterStopId: string; stopIds: string[]; done: boolean; started: boolean }

export interface RoadmapView {
  slug: string
  title: string
  description: string
  url: string
  /** Slugs of the beginner friendly and detailed versions, when roadmap.sh has both. */
  versions: { friendly: string; detailed: string } | null
  level: Level | null
  placementDone: boolean
  stops: StopView[]
  projects: ProjectSlot[]
  nextStopId: string | null
}

export interface RoadmapSummary {
  slug: string
  title: string
  /** The detailed roadmap this is the beginner friendly version of. */
  friendlyOf: string | null
  loaded: boolean
  started: boolean
  total: number
  done: number
  known: number
  concepts: number
  lastOpened: number | null
  nextStop: { id: string; title: string } | null
}

export interface Home { roadmaps: RoadmapSummary[]; due: number; nextDueAt: number | null; learned: number }

export interface Settings { model: string }
