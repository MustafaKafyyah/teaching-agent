import { describe, expect, it, vi } from 'vitest'
import { EXHIBITS, exhibitFor } from '../shared/scenes.ts'
import { ICONS, layout, linksOf, type Scene } from '../shared/visual.ts'
import { nextWord } from '../src/visuals/sims/language.tsx'

vi.mock('../server/ai.ts', () => ({ generate: vi.fn() }))
process.env.DB_FILE = ':memory:'
const { acceptScene } = await import('../server/visuals.ts')
const { hostOf, isPublic } = await import('../server/trace.ts')

const scenes = EXHIBITS.map((e) => e.visual).filter((v) => v.kind !== 'sim')

describe('hand-made visuals', () => {
  it('have unique ids and never compete for an idea', () => {
    expect(new Set(EXHIBITS.map((e) => e.id)).size).toBe(EXHIBITS.length)
    const keys = EXHIBITS.flatMap((e) => e.keys)
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([])
    expect(exhibitFor('https')).toMatchObject({ sim: 'https' })
    expect(exhibitFor('nothing-like-this')).toBeNull()
  })

  it.each(scenes.map((s) => [s.title, s] as const))('%s only refers to parts that exist', (_, s) => {
    const ids = new Set(s.parts.map((p) => p.id))
    for (const id of [...s.links.flatMap((l) => [l.from, l.to]), ...s.steps.flatMap((x) => [...(x.focus ?? []), ...(x.moves ?? []).flatMap((m) => [m.from, m.to])])]) expect(ids).toContain(id)
    for (const p of s.parts) expect(ICONS).toContain(p.icon)
    for (const x of s.steps) {
      if (s.kind === 'sequence') expect(x.moves).toHaveLength(1)
      if (s.kind === 'graph' || s.kind === 'stack') expect((x.moves?.length ?? 0) + (x.focus?.length ?? 0)).toBeGreaterThan(0)
      if (s.kind === 'table') for (const r of x.rows!) expect(r).toHaveLength(x.columns!.length)
    }
  })
})

describe('flow layout', () => {
  it.each([300, 520, 700])('keeps every part inside and apart at %i px', (width) => {
    for (const s of scenes.filter((x) => x.kind === 'graph')) {
      const { boxes, height } = layout(s.parts, linksOf(s), width)
      for (const b of boxes) {
        expect(b.x - b.w / 2).toBeGreaterThanOrEqual(0)
        expect(b.x + b.w / 2).toBeLessThanOrEqual(width)
        expect(b.y - b.h / 2).toBeGreaterThanOrEqual(0)
        expect(b.y + b.h / 2).toBeLessThanOrEqual(height)
        for (const c of boxes) if (b.id < c.id) expect(Math.abs(b.x - c.x) >= b.w || Math.abs(b.y - c.y) >= b.h).toBe(true)
      }
    }
  })
  it('copes with loops and sends replies back along the same line', () => {
    const parts = ['a', 'b'].map((id) => ({ id, label: id, icon: 'box' as const }))
    const links = linksOf({ links: [{ from: 'a', to: 'b' }], steps: [{ title: '', note: '', moves: [{ from: 'b', to: 'a' }] }] })
    expect(links).toEqual([{ from: 'a', to: 'b' }])
    expect(layout(parts, [...links, { from: 'b', to: 'a' }], 600).edges).toHaveLength(2)
  })
})

describe('visuals drawn by the tutor', () => {
  const step = (from: string, to: string) => ({ title: 'T', note: 'N', moves: [{ from, to }] })
  const draft = { kind: 'graph' as const, title: 'G', parts: [{ id: 'a', label: 'A', icon: 'rocket' }, { id: 'b', label: 'B', icon: 'server' }], links: [{ from: 'a', to: 'ghost' }], steps: [step('a', 'b'), step('b', 'a'), step('a', 'b'), step('a', 'ghost')] }
  it('keeps what can be drawn and drops the rest', () => {
    const s = acceptScene(draft) as Scene
    expect(s.steps).toHaveLength(3)
    expect(s.links).toEqual([])
    expect(s.parts.map((p) => p.icon)).toEqual(['box', 'server'])
  })
  it('refuses one with too little left', () => {
    expect(acceptScene({ ...draft, steps: draft.steps.slice(2) })).toBeNull()
    expect(acceptScene({ ...draft, parts: draft.parts.slice(0, 1) })).toBeNull()
    expect(acceptScene({ kind: 'table', title: 'T', parts: [], steps: [1, 2, 3].map(() => ({ title: 'T', note: 'N', columns: ['a', 'b'], rows: [['only one']] })) })).toBeNull()
  })
})

describe('tracing a real site', () => {
  it('never contacts private or special addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:db8::1', 'nonsense']) expect(isPublic(ip), ip).toBe(false)
    for (const ip of ['93.184.215.14', '8.8.8.8', '2606:4700::6810:84e5']) expect(isPublic(ip), ip).toBe(true)
  })
  it('accepts website names only', () => {
    expect(hostOf('Example.com')).toBe('example.com')
    expect(hostOf('https://www.example.com/a?b')).toBe('www.example.com')
    for (const s of ['localhost', '127.0.0.1', '2130706433', '0x7f.1', 'http://[::1]/', 'example.com:8080', 'file:///etc/passwd', 'a b', '']) expect(() => hostOf(s), s).toThrow()
  })
})

it('turns scores into chances the way models do', () => {
  const p = nextWord([2, 1, 0], 1, 3, 1)
  expect(p.reduce((a, b) => a + b)).toBeCloseTo(1)
  expect(p[0]).toBeCloseTo(0.665, 2)
  expect(nextWord([2, 1, 0], 1, 1, 1)).toEqual([1, 0, 0])
  expect(nextWord([2, 1, 0], 1, 3, 0.6)).toEqual([1, 0, 0])
  expect(nextWord([2, 1, 0], 0.1, 3, 1)[0]).toBeGreaterThan(0.99)
})
