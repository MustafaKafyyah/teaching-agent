import { describe, expect, it } from 'vitest'
import { buildCurriculum, conceptKey } from '../server/curriculum.ts'

const node = (id: string, type: string, label: string, x: number, y: number, h = 49, w = 200) =>
  ({ id, type, position: { x, y }, width: w, height: h, data: { label } })
const build = (nodes: ReturnType<typeof node>[], edges: [string, string][] = []) =>
  buildCurriculum({ slug: 's', title: 'S', nodes, edges: edges.map(([source, target]) => ({ source, target })) })
const outline = (c: ReturnType<typeof build>) => c.stops.map((s) => `${s.title}: ${s.concepts.map((k) => k.title).join(', ')}`)

describe('buildCurriculum', () => {
  it('orders topics down the page and attaches nearby subtopics', () => {
    expect(outline(build([
      node('b', 'topic', 'Second', 0, 600), node('a', 'topic', 'First', 0, 0),
      node('a1', 'subtopic', 'One', 300, 0), node('a2', 'subtopic', 'Two', 300, 53), node('b1', 'subtopic', 'Three', 300, 600),
    ]))).toEqual(['First: First, One, Two', 'Second: Second, Three'])
  })

  it('trusts a drawn line over distance', () => {
    expect(outline(build([
      node('a', 'topic', 'First', 0, 0), node('b', 'topic', 'Second', 0, 600), node('x', 'subtopic', 'Far', 300, 0),
    ], [['b', 'x']]))).toEqual(['First: First', 'Second: Second, Far'])
  })

  it('gives a headed group its own stop, and splits long ones', () => {
    const list = Array.from({ length: 8 }, (_, i) => node(`n${i}`, 'subtopic', `T${i}`, 300, 60 + i * 53))
    const c = build([node('a', 'topic', 'Topic', 0, 200), node('x', 'subtopic', 'Near', -220, 200), node('h', 'label', 'Tools', 300, 20, 30), ...list])
    expect(c.stops.map((s) => [s.title, s.part?.index ?? null, s.concepts.length])).toEqual([['Topic', null, 2], ['Tools', 1, 4], ['Tools', 2, 4]])
    expect(new Set(c.stops.map((s) => s.id)).size).toBe(3)
  })

  it('splits comma lists but not inside brackets, and leaves out checkpoints', () => {
    expect(outline(build([
      node('a', 'topic', 'ML', 0, 0), node('t', 'todo', 'Classic (Sup., Unsup.), Deep', 0, 53), node('c', 'subtopic', 'Checkpoint - Apps', 0, 106),
    ]))).toEqual(['ML: ML, Classic (Sup., Unsup.), Deep'])
  })
})

describe('conceptKey', () => {
  it('shares the same idea across roadmaps', () => {
    expect(conceptKey('RAG', 'a', 'x')).toBe(conceptKey('What are RAGs?', 'b', 'y'))
    expect(conceptKey('JWT Auth', 'a', 'x')).toBe(conceptKey('JWT ', 'b', 'y'))
  })
  it('keeps vague names separate, and C, C++ and C# apart', () => {
    expect(conceptKey('Introduction', 'a', 'Introduction')).not.toBe(conceptKey('Introduction', 'b', 'Introduction'))
    expect(new Set(['C', 'C++', 'C#'].map((l) => conceptKey(l, 'a', 'x'))).size).toBe(3)
  })
})
