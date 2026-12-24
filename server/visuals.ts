/** Pictures of ideas: hand-made ones where they exist, otherwise drawn by the tutor when asked. */
import { z } from 'zod'
import { exhibitFor } from '../shared/scenes.ts'
import type { Concept, Level } from '../shared/types.ts'
import { ICONS, type Icon, type LessonVisual, type Scene, type Step } from '../shared/visual.ts'
import { generate } from './ai.ts'
import { readMaterial, saveMaterial } from './db.ts'
import { HttpError } from './errors.ts'
import { LEVELS, once, VOICE } from './teach.ts'

/** One flat shape for every kind of picture, for the same reason questions use one. */
export const SceneDraft = z.object({
  kind: z.enum(['sequence', 'graph', 'stack', 'table']),
  title: z.string(),
  parts: z.array(z.object({ id: z.string(), label: z.string(), icon: z.string(), detail: z.string().optional() })),
  links: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
  steps: z.array(z.object({
    title: z.string(), note: z.string(),
    moves: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
    focus: z.array(z.string()).optional(),
    wire: z.string().optional(),
    columns: z.array(z.string()).optional(), rows: z.array(z.array(z.string())).optional(), mark: z.array(z.number()).optional(),
  })),
})
export type SceneDraft = z.infer<typeof SceneDraft>

const LIMITS = { sequence: [2, 4], graph: [2, 7], stack: [2, 7], table: [0, 7] } as const

/** Keeps only what can be drawn. Returns null when too little is left to explain anything. */
export function acceptScene(d: SceneDraft): Scene | null {
  const [fewest, most] = LIMITS[d.kind]
  const parts = d.kind === 'table' ? [] : d.parts
    .filter((p, i, all) => p.id && p.label.trim() && all.findIndex((q) => q.id === p.id) === i)
    .map((p) => ({
      id: p.id, label: p.label.trim(), icon: ICONS.includes(p.icon as Icon) ? (p.icon as Icon) : ('box' as const),
      ...(p.detail?.trim() ? { detail: p.detail.trim() } : {}),
    }))
  if (parts.length < fewest || parts.length > most) return null
  const known = new Set(parts.map((p) => p.id))
  const real = (m: { from: string; to: string }) => known.has(m.from) && known.has(m.to)

  const steps: Step[] = []
  for (const s of d.steps.slice(0, 10)) {
    if (!s.title.trim() || !s.note.trim()) continue
    const step: Step = { title: s.title.trim(), note: s.note.trim(), ...(s.wire?.trim() ? { wire: s.wire } : {}) }
    if (d.kind === 'table') {
      const columns = s.columns ?? []
      const rows = (s.rows ?? []).filter((r) => r.length === columns.length).slice(0, 8)
      if (!columns.length || columns.length > 6 || !rows.length) continue
      Object.assign(step, { columns, rows, mark: (s.mark ?? []).filter((i) => Number.isInteger(i) && i >= 0 && i < rows.length) })
    } else {
      const moves = d.kind === 'stack' ? [] : (s.moves ?? []).filter(real)
      const focus = (s.focus ?? []).filter((id) => known.has(id))
      // A message always goes somewhere; anything else at least has to point at something.
      if (d.kind === 'sequence' ? !moves.length : !moves.length && !focus.length) continue
      Object.assign(step, { moves: d.kind === 'sequence' ? moves.slice(0, 1) : moves, focus })
    }
    steps.push(step)
  }
  if (steps.length < 3) return null
  return { kind: d.kind, title: d.title.trim(), parts, links: d.kind === 'graph' ? (d.links ?? []).filter((l) => real(l) && l.from !== l.to) : [], steps }
}

export function savedVisual(key: string, level: Level): LessonVisual | null {
  const made = exhibitFor(key)
  if (made) return { visual: made, drawn: false }
  const scene = readMaterial<Scene>('visual', key, level)
  return scene && { visual: scene, drawn: true }
}

export function drawVisual(model: string, level: Level, concept: Concept, roadmap: string, again: boolean): Promise<LessonVisual> {
  const saved = savedVisual(concept.key, level)
  if (saved && !(again && saved.drawn)) return Promise.resolve(saved)
  return once(`visual:${concept.key}:${level}`, async () => {
    const draft = await generate(SceneDraft, {
      model,
      system: `You design small step-by-step animations that explain technical ideas to ${LEVELS[level]}.\n${VOICE}`,
      prompt: `Design an animation that shows how "${concept.title}" works (part of "${concept.context}" on the ${roadmap} roadmap).

Pick the kind that fits:
- sequence: messages between 2 to 4 parties, in order. Each step has exactly one move; the step title is the message itself. A party doing something alone moves to itself.
- graph: something flowing through a system of 3 to 7 parts. Give every link, in the direction things flow. Steps move along links, and can use several at once; a step about one part uses focus instead.
- stack: 3 to 6 layers or ingredients, top first, each with a short detail. Steps use focus to walk through them.
- table: only when the data itself is the point, otherwise prefer something that moves. A small, concrete set of data that changes from step to step. Leave parts empty. Every step repeats all its columns (at most 5) and rows (at most 6), and mark lists the 0-based rows to look at.

Follow one concrete example from start to finish, with real-looking names and values, so the learner sees cause and effect. If the idea is a product or a category, show what happens when someone uses it. Include the moment it goes wrong or costs something, if that's what makes the idea click.

- title: under 8 words, says what they'll see
- parts: id is a short lowercase word, label is at most 3 words, icon is one of: ${ICONS.join(', ')}
- steps: 4 to 8. title is at most 6 words. note is one or two sentences that add what the picture can't show.
- wire: only where seeing the literal message, code or numbers helps; at most 6 short lines.
${again && saved ? `\nThe learner asked for a different one. Take another angle than this:\n${JSON.stringify({ title: saved.visual.title, kind: saved.visual.kind })}` : ''}`,
    })
    const scene = acceptScene(draft)
    if (!scene) throw new HttpError(502, "Claude's drawing didn't come out right. Try again.")
    saveMaterial('visual', concept.key, level, scene)
    return { visual: scene, drawn: true }
  })
}
