/** Question shapes: what Claude writes, what we store, what the browser sees, and how answers are scored. */
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Answer, CodeTest, Concept, Grade, Question } from '../shared/types.ts'
import { QUESTION_TYPES } from '../shared/types.ts'

/** One flat shape for every type: far more reliable to generate than nine nested variants. */
export const DraftQuestion = z.object({
  type: z.enum(QUESTION_TYPES),
  conceptKey: z.string(),
  prompt: z.string(),
  snippet: z.string().optional(),
  options: z.array(z.string()).optional(),
  correct: z.array(z.number()).optional(),
  truth: z.boolean().optional(),
  sentence: z.string().optional(),
  accepted: z.array(z.string()).optional(),
  distractors: z.array(z.string()).optional(),
  language: z.string().optional(),
  starter: z.string().optional(),
  solution: z.string().optional(),
  tests: z.array(z.object({ call: z.string(), expected: z.string() })).optional(),
  pairs: z.array(z.object({ left: z.string(), right: z.string() })).optional(),
  steps: z.array(z.string()).optional(),
  modelAnswer: z.string().optional(),
  explanation: z.string(),
})
export type DraftQuestion = z.infer<typeof DraftQuestion>

interface Base { id: string; conceptKey: string; conceptTitle: string; prompt: string; snippet?: string; explanation: string }
export type StoredQuestion =
  | (Base & { type: 'mcq' | 'multi_select'; options: string[]; correct: number[] })
  | (Base & { type: 'true_false'; truth: boolean })
  | (Base & { type: 'fill_blank'; sentence: string; accepted: string[]; wordBank: string[] })
  | (Base & { type: 'short_answer' | 'voice'; modelAnswer: string })
  | (Base & { type: 'code'; language: string; starter: string; solution: string; tests: CodeTest[] })
  /** answer[i] is the index in `right` that belongs with left[i]. */
  | (Base & { type: 'match'; left: string[]; right: string[]; answer: number[] })
  /** answer is the item indexes in their right order. */
  | (Base & { type: 'order'; items: string[]; answer: number[] })

function shuffled(n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
/** A shuffle that never hands over the answer by leaving everything in place. */
function scrambled(n: number): number[] {
  let a = shuffled(n)
  while (n > 1 && a.every((v, i) => v === i)) a = shuffled(n)
  return a
}

const unique = (a: string[]) => new Set(a.map((s) => s.trim().toLowerCase())).size === a.length
const isJson = (s: string) => { try { JSON.parse(s); return true } catch { return false } }
export const runsInBrowser = (language: string) => ['javascript', 'python'].includes(language)
const langName = (s = '') => ({ js: 'javascript', node: 'javascript', 'node.js': 'javascript', py: 'python', python3: 'python' })[s.toLowerCase()] ?? s.toLowerCase()

/** Checks a drafted question is answerable, and shuffles it. Returns null for anything malformed. */
export function accept(d: DraftQuestion, concepts: Concept[]): StoredQuestion | null {
  const concept = concepts.find((c) => c.key === d.conceptKey)
  if (!concept || !d.prompt.trim()) return null
  const base: Base = {
    id: randomUUID(), conceptKey: concept.key, conceptTitle: concept.title,
    prompt: d.prompt.trim(), explanation: d.explanation.trim(), ...(d.snippet?.trim() ? { snippet: d.snippet } : {}),
  }
  switch (d.type) {
    case 'mcq':
    case 'multi_select': {
      const options = d.options ?? []
      const correct = [...new Set(d.correct ?? [])]
      if (options.length < 3 || options.length > 6 || !unique(options)) return null
      if (!correct.length || correct.some((i) => !Number.isInteger(i) || i < 0 || i >= options.length)) return null
      if (d.type === 'mcq' ? correct.length !== 1 : correct.length < 2 || correct.length === options.length) return null
      const order = shuffled(options.length)
      return { ...base, type: d.type, options: order.map((i) => options[i]), correct: correct.map((c) => order.indexOf(c)).sort() }
    }
    case 'true_false':
      return typeof d.truth === 'boolean' ? { ...base, type: 'true_false', truth: d.truth } : null
    case 'fill_blank': {
      const sentence = (d.sentence ?? '').replace(/_{3,}/g, '___')
      const accepted = (d.accepted ?? []).map((s) => s.trim()).filter(Boolean)
      if (sentence.split('___').length !== 2 || !accepted.length) return null
      const wrong = (d.distractors ?? []).filter((w) => w.trim() && !accepted.some((a) => fold(a) === fold(w))).slice(0, 4)
      const bank = wrong.length >= 2 ? [accepted[0], ...wrong] : []
      return { ...base, type: 'fill_blank', sentence, accepted, wordBank: shuffled(bank.length).map((i) => bank[i]) }
    }
    case 'short_answer':
    case 'voice':
      return d.modelAnswer?.trim() ? { ...base, type: d.type, modelAnswer: d.modelAnswer.trim() } : null
    case 'code': {
      const language = langName(d.language)
      if (!language || !d.starter?.trim() || !d.solution?.trim() || d.starter.trim() === d.solution.trim()) return null
      const tests = runsInBrowser(language) ? (d.tests ?? []).filter((t) => t.call.trim() && isJson(t.expected)) : []
      return { ...base, type: 'code', language, starter: d.starter, solution: d.solution, tests }
    }
    case 'match': {
      const pairs = d.pairs ?? []
      if (pairs.length < 3 || pairs.length > 6 || !unique(pairs.map((p) => p.left)) || !unique(pairs.map((p) => p.right))) return null
      const order = scrambled(pairs.length)
      return { ...base, type: 'match', left: pairs.map((p) => p.left), right: order.map((i) => pairs[i].right), answer: pairs.map((_, i) => order.indexOf(i)) }
    }
    case 'order': {
      const steps = d.steps ?? []
      if (steps.length < 3 || steps.length > 7 || !unique(steps)) return null
      const order = scrambled(steps.length)
      return { ...base, type: 'order', items: order.map((i) => steps[i]), answer: steps.map((_, i) => order.indexOf(i)) }
    }
  }
}

/** Strips everything that gives the answer away. */
export function toPublic(q: StoredQuestion): Question {
  const base = { id: q.id, conceptKey: q.conceptKey, conceptTitle: q.conceptTitle, prompt: q.prompt, ...(q.snippet ? { snippet: q.snippet } : {}) }
  switch (q.type) {
    case 'mcq':
    case 'multi_select': return { ...base, type: q.type, options: q.options }
    case 'true_false': return { ...base, type: q.type }
    case 'fill_blank': return { ...base, type: q.type, sentence: q.sentence, wordBank: q.wordBank }
    case 'short_answer':
    case 'voice': return { ...base, type: q.type }
    case 'code': return { ...base, type: q.type, language: q.language, starter: q.starter, tests: q.tests }
    case 'match': return { ...base, type: q.type, left: q.left, right: q.right }
    case 'order': return { ...base, type: q.type, items: q.items }
  }
}

export function correctAnswer(q: StoredQuestion): string {
  switch (q.type) {
    case 'mcq':
    case 'multi_select': return q.correct.map((i) => q.options[i]).join('\n')
    case 'true_false': return q.truth ? 'True' : 'False'
    case 'fill_blank': return q.accepted[0]
    case 'short_answer':
    case 'voice': return q.modelAnswer
    case 'code': return q.solution
    case 'match': return q.left.map((l, i) => `${l} → ${q.right[q.answer[i]]}`).join('\n')
    case 'order': return q.answer.map((i, n) => `${n + 1}. ${q.items[i]}`).join('\n')
  }
}

/** What the learner answered, in words. Used for grading and for reviews. */
export function describeAnswer(q: StoredQuestion, a: Answer): string {
  if (a.kind === 'skip') return "(said they don't know)"
  if (a.kind === 'text') return a.value
  if (a.kind === 'bool') return a.value ? 'True' : 'False'
  if (a.kind === 'code') return a.value
  if (a.kind === 'choice' && 'options' in q) return a.indexes.map((i) => q.options[i]).join('; ') || '(nothing)'
  if (a.kind === 'sequence' && q.type === 'match') return q.left.map((l, i) => `${l} → ${q.right[a.indexes[i]] ?? '?'}`).join('; ')
  if (a.kind === 'sequence' && q.type === 'order') return a.indexes.map((i) => q.items[i]).join(' → ')
  return '(no answer)'
}

const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}+#]+/gu, '')

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

/** Is this answer the right kind for this question? */
export function fits(q: StoredQuestion, a: Answer): boolean {
  if (a.kind === 'skip') return true
  switch (q.type) {
    case 'mcq':
    case 'multi_select': return a.kind === 'choice'
    case 'true_false': return a.kind === 'bool'
    case 'fill_blank':
    case 'short_answer':
    case 'voice': return a.kind === 'text'
    case 'code': return a.kind === 'code'
    case 'match':
    case 'order': return a.kind === 'sequence'
  }
}

/** Scores without AI where that's certain; returns null when a person (or Claude) would need to read it. */
export function gradeLocally(q: StoredQuestion, a: Answer): Grade | null {
  const correct = correctAnswer(q)
  const done = (score: number): Grade => ({ score, feedback: q.explanation, correct })
  if (a.kind === 'skip') return done(0)

  if ((q.type === 'mcq' || q.type === 'multi_select') && a.kind === 'choice') {
    const picked = new Set(a.indexes)
    const hits = q.correct.filter((i) => picked.has(i)).length
    if (q.type === 'mcq') return done(hits === 1 && picked.size === 1 ? 1 : 0)
    return done(Math.max(0, (hits - (picked.size - hits)) / q.correct.length))
  }
  if (q.type === 'true_false' && a.kind === 'bool') return done(a.value === q.truth ? 1 : 0)
  if ((q.type === 'match' || q.type === 'order') && a.kind === 'sequence') {
    return done(q.answer.filter((v, i) => a.indexes[i] === v).length / q.answer.length)
  }
  if (a.kind === 'text' && !a.value.trim()) return done(0)
  if (q.type === 'fill_blank' && a.kind === 'text') {
    const given = fold(a.value)
    if (q.accepted.some((x) => fold(x) === given)) return done(1)
    // Picked from the word bank, so there's nothing to interpret.
    if (q.wordBank.some((w) => fold(w) === given)) return done(0)
    if (q.accepted.some((x) => fold(x).length >= 6 && editDistance(fold(x), given) === 1)) {
      return { ...done(1), feedback: `Right (spelled "${q.accepted[0]}"). ${q.explanation}` }
    }
    return null
  }
  if (q.type === 'code' && a.kind === 'code' && a.run.ran && a.run.total > 0 && a.run.passed === a.run.total) {
    return { ...done(1), feedback: `All ${a.run.total} checks pass. ${q.explanation}` }
  }
  return null
}
