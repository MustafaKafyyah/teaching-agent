import { describe, expect, it } from 'vitest'
import { accept, correctAnswer, gradeLocally, toPublic, type DraftQuestion, type StoredQuestion } from '../server/questions.ts'
import type { Answer, CodeRun } from '../shared/types.ts'

const concepts = [{ key: 'http', title: 'HTTP', context: 'Basics' }]
const draft = (d: Partial<DraftQuestion>) => ({ conceptKey: 'http', prompt: 'Q?', explanation: 'Because.', ...d }) as DraftQuestion
type Of<T> = T extends StoredQuestion['type'] ? StoredQuestion & { type: T } : never
const make = <const T extends StoredQuestion['type']>(d: Partial<DraftQuestion> & { type: T }) => {
  const q = accept(draft(d), concepts)
  if (!q) throw new Error('rejected')
  return q as Of<T>
}
const score = (q: StoredQuestion, a: Answer) => gradeLocally(q, a)?.score ?? null
const ran = (passed: number, total: number): CodeRun => ({ ran: true, passed, total, output: '' })

describe('accepting drafted questions', () => {
  it.each([
    ['unknown concept', { type: 'true_false', truth: true, conceptKey: 'nope' }],
    ['mcq answer out of range', { type: 'mcq', options: ['a', 'b', 'c'], correct: [3] }],
    ['mcq with two answers', { type: 'mcq', options: ['a', 'b', 'c'], correct: [0, 1] }],
    ['mcq with repeated options', { type: 'mcq', options: ['a', 'A ', 'c'], correct: [0] }],
    ['multi-select where everything is right', { type: 'multi_select', options: ['a', 'b', 'c'], correct: [0, 1, 2] }],
    ['two blanks', { type: 'fill_blank', sentence: '___ and ___', accepted: ['a'] }],
    ['no blank', { type: 'fill_blank', sentence: 'none', accepted: ['a'] }],
    ['match with an ambiguous right side', { type: 'match', pairs: [{ left: 'a', right: 'x' }, { left: 'b', right: 'x' }, { left: 'c', right: 'y' }] }],
    ['code whose starter is already solved', { type: 'code', language: 'python', starter: 'x', solution: 'x' }],
    ['true/false without an answer', { type: 'true_false' }],
  ] as [string, Partial<DraftQuestion>][])('rejects %s', (_n, d) => expect(accept(draft(d), concepts)).toBeNull())

  it('keeps the right option right after shuffling', () => {
    for (let i = 0; i < 40; i++) {
      const q = make({ type: 'mcq', options: ['right', 'b', 'c', 'd'], correct: [0] })
      expect(correctAnswer(q)).toBe('right')
      expect(score(q, { kind: 'choice', indexes: [q.options.indexOf('right')] })).toBe(1)
      expect(score(q, { kind: 'choice', indexes: [q.options.indexOf('b')] })).toBe(0)
    }
  })

  it('drops code tests whose expected value is not JSON, and tests for languages that cannot run here', () => {
    const base = { type: 'code' as const, starter: 'a', solution: 'b', tests: [{ call: 'f()', expected: '3' }, { call: 'f()', expected: 'oops' }] }
    expect(make({ ...base, language: 'JS' }).tests).toHaveLength(1)
    expect(make({ ...base, language: 'go' }).tests).toHaveLength(0)
  })
})

describe('what the browser receives', () => {
  it('never contains the answer', () => {
    const all = [
      make({ type: 'mcq', options: ['a', 'b', 'c'], correct: [0] }),
      make({ type: 'true_false', truth: true }),
      make({ type: 'fill_blank', sentence: 'a ___', accepted: ['SECRET'] }),
      make({ type: 'short_answer', modelAnswer: 'SECRET' }),
      make({ type: 'code', language: 'go', starter: 'x', solution: 'SECRET' }),
      make({ type: 'match', pairs: [1, 2, 3].map((n) => ({ left: `l${n}`, right: `r${n}` })) }),
      make({ type: 'order', steps: ['a', 'b', 'c'] }),
    ]
    for (const q of all) {
      const pub = toPublic(q)
      expect(JSON.stringify(pub)).not.toContain('SECRET')
      for (const k of ['correct', 'truth', 'accepted', 'modelAnswer', 'solution', 'answer', 'explanation']) expect(pub).not.toHaveProperty(k)
    }
  })
})

describe('grading without AI', () => {
  it('gives partial credit for multi-select but not for ticking everything', () => {
    const q = make({ type: 'multi_select', options: ['a', 'b', 'c', 'd'], correct: [0, 1] })
    const i = (s: string) => q.options.indexOf(s)
    expect(score(q, { kind: 'choice', indexes: [i('a'), i('b')] })).toBe(1)
    expect(score(q, { kind: 'choice', indexes: [i('a')] })).toBe(0.5)
    expect(score(q, { kind: 'choice', indexes: [0, 1, 2, 3] })).toBe(0)
  })

  it('scores matching and ordering, however they were shuffled', () => {
    const m = make({ type: 'match', pairs: ['a', 'b', 'c', 'd'].map((l) => ({ left: l, right: l.toUpperCase() })) })
    const right = m.left.map((l) => m.right.indexOf(l.toUpperCase()))
    expect(score(m, { kind: 'sequence', indexes: right })).toBe(1)
    expect(score(m, { kind: 'sequence', indexes: [right[1], right[0], right[2], right[3]] })).toBe(0.5)
    const o = make({ type: 'order', steps: ['1', '2', '3', '4'] })
    expect(score(o, { kind: 'sequence', indexes: ['1', '2', '3', '4'].map((s) => o.items.indexOf(s)) })).toBe(1)
    expect(score(o, { kind: 'sequence', indexes: [0, 1, 2, 3] })).toBeLessThan(1)
  })

  it('is forgiving about spelling and punctuation in blanks, and asks Claude when unsure', () => {
    const q = make({ type: 'fill_blank', sentence: 'It is ___', accepted: ['stateless'], distractors: ['encrypted', 'fast', 'binary'] })
    const s = (value: string) => score(q, { kind: 'text', value })
    expect(s(' Stateless. ')).toBe(1)
    expect(s('stateles')).toBe(1)
    expect(s('encrypted')).toBe(0)
    expect(s('')).toBe(0)
    expect(s('without memory')).toBeNull()
  })

  it('does not confuse C, C++ and C#', () => {
    const q = make({ type: 'fill_blank', sentence: '___', accepted: ['C#'] })
    expect(score(q, { kind: 'text', value: 'c#' })).toBe(1)
    expect(score(q, { kind: 'text', value: 'c++' })).toBeNull()
  })

  it('passes code only when every check ran and passed', () => {
    const q = make({ type: 'code', language: 'python', starter: 'a', solution: 'b', tests: [{ call: 'f()', expected: '1' }] })
    expect(score(q, { kind: 'code', value: 'x', run: ran(2, 2) })).toBe(1)
    expect(score(q, { kind: 'code', value: 'x', run: ran(1, 2) })).toBeNull()
    expect(score(q, { kind: 'code', value: 'x', run: { ...ran(0, 0), ran: false } })).toBeNull()
  })

  it('scores "I don\'t know" as zero and still explains', () => {
    expect(gradeLocally(make({ type: 'short_answer', modelAnswer: 'M' }), { kind: 'skip' })).toEqual({ score: 0, feedback: 'Because.', correct: 'M' })
  })
})
