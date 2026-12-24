/** Step-by-step pictures: what they're made of, and how a flow diagram is laid out. */

export const ICONS = [
  'user', 'laptop', 'globe', 'server', 'database', 'lock', 'key', 'cloud', 'file', 'brain', 'bot', 'wrench',
  'queue', 'cache', 'search', 'shield', 'mail', 'gear', 'chart', 'code', 'clock', 'box',
] as const
export type Icon = (typeof ICONS)[number]

export interface Part { id: string; label: string; icon: Icon; /** Shown on a stack's slabs. */ detail?: string }
export interface Move { from: string; to: string }
export interface Step {
  title: string
  note: string
  /** What travels in this step. From and to are the same when a part does something by itself. */
  moves?: Move[]
  focus?: string[]
  /** The literal message or code. */
  wire?: string
  /** Encrypted on the way, so someone listening can't read `wire`. */
  sealed?: boolean
  columns?: string[]
  rows?: string[][]
  /** Rows to highlight. */
  mark?: number[]
}
export interface Scene {
  /** sequence: messages between parties. graph: something moving through a system. stack: layers, top first. table: data changing shape. */
  kind: 'sequence' | 'graph' | 'stack' | 'table'
  title: string
  parts: Part[]
  links: Move[]
  steps: Step[]
}

export const SIMS = ['https', 'http', 'sampling', 'descent', 'averages', 'threshold', 'clusters', 'rate-limit', 'balancer', 'index', 'embeddings'] as const
export type SimId = (typeof SIMS)[number]
export type Visual = Scene | { kind: 'sim'; sim: SimId; title: string }

/** What a lesson shows, and whether the tutor drew it (and so could be asked for another). */
export interface LessonVisual { visual: Visual; drawn: boolean }

/** A real request to a real site, as measured from this computer. Times are in milliseconds. */
export interface Trace {
  host: string
  address: string
  phases: { name: string; ms: number; what: string }[]
  tls: { version: string; cipher: string; keyExchange: string | null }
  certificate: { name: string; issuer: string; from: string; to: string; chain: string[] }
  response: { status: number; text: string; headers: [string, string][] }
}

// ------------------------------------------------------------------ layout

export interface Box { id: string; x: number; y: number; w: number; h: number }
export interface Edge extends Move { path: string }
export interface Layout { boxes: Box[]; edges: Edge[]; width: number; height: number }

/** Places parts in the order things flow: left to right when there's room, otherwise top to bottom. */
export function layout(parts: Part[], links: Move[], width: number): Layout {
  const out = new Map(parts.map((p) => [p.id, links.filter((l) => l.from === p.id).map((l) => l.to)]))
  const back = new Set<string>()
  const order: string[] = []
  const state = new Map<string, 'open' | 'done'>()
  const visit = (id: string) => {
    state.set(id, 'open')
    for (const to of out.get(id) ?? []) {
      if (state.get(to) === 'open') back.add(`${id}>${to}`)
      else if (!state.has(to)) visit(to)
    }
    state.set(id, 'done')
    order.unshift(id)
  }
  for (const p of parts) if (!state.has(p.id)) visit(p.id)

  const rank = new Map(parts.map((p) => [p.id, 0]))
  for (const id of order) for (const to of out.get(id) ?? []) {
    if (!back.has(`${id}>${to}`)) rank.set(to, Math.max(rank.get(to)!, rank.get(id)! + 1))
  }
  const ranks: string[][] = []
  for (const p of parts) (ranks[rank.get(p.id)!] ??= []).push(p.id)

  const across = ranks.length * 126 <= width
  const widest = Math.max(...ranks.map((r) => r.length))
  const share = new Map(ranks.flatMap((ids) => ids.map((id, i) => [id, (i + 0.5) / ids.length] as const)))
  /** Lines that go back, or jump over a part, run round the outside: 1 below (or right), -1 above (or left). 0 goes straight. */
  const round = (l: Move): number => {
    const returns = back.has(`${l.from}>${l.to}`)
    if (!returns && rank.get(l.to)! - rank.get(l.from)! <= 1) return 0
    // Take the side the ends are on, so the line doesn't pass behind a neighbour.
    const lean = share.get(l.from)! + share.get(l.to)! - 1
    return Math.abs(lean) > 0.01 ? Math.sign(lean) : returns ? 1 : -1
  }
  const before = links.some((l) => round(l) < 0) ? 36 : 6
  const after = links.some((l) => round(l) > 0) ? 36 : 6
  const w = across ? Math.min(136, width / ranks.length - 36) : Math.min(180, (width - before - after) / widest - 12)
  const h = across ? 84 : 70
  const height = across ? before + widest * (h + 18) + after : ranks.length * (h + 34) - 28
  const at = new Map<string, Box>()
  ranks.forEach((ids, r) => ids.forEach((id) => {
    const along = share.get(id)!
    at.set(id, across
      ? { id, x: ((r + 0.5) / ranks.length) * width, y: before + along * widest * (h + 18), w, h }
      : { id, x: before + along * (width - before - after), y: 3 + h / 2 + r * (h + 34), w, h })
  }))

  const gap = 5
  const edges = links.map((l) => {
    const a = at.get(l.from)!
    const b = at.get(l.to)!
    const n = (v: number) => v.toFixed(1)
    const s = round(l)
    let path: string
    if (across && s) {
      const lane = s > 0 ? height - 4 : 4
      const curve = lane + s * 12
      path = `M${n(a.x + 8 * s)} ${n(a.y + s * a.h / 2)} C${n(a.x + 8 * s)} ${n(curve)} ${n(b.x + 8 * s)} ${n(curve)} ${n(b.x + 8 * s)} ${n(b.y + s * (b.h / 2 + gap))}`
    } else if (across) {
      const x1 = a.x + a.w / 2, x2 = b.x - b.w / 2 - gap, mid = (x1 + x2) / 2
      path = `M${n(x1)} ${n(a.y)} C${n(mid)} ${n(a.y)} ${n(mid)} ${n(b.y)} ${n(x2)} ${n(b.y)}`
    } else if (s) {
      const lane = s > 0 ? width : 0
      path = `M${n(a.x + s * a.w / 2)} ${n(a.y)} C${n(lane)} ${n(a.y)} ${n(lane)} ${n(b.y)} ${n(b.x + s * (b.w / 2 + gap))} ${n(b.y)}`
    } else {
      const y1 = a.y + a.h / 2, y2 = b.y - b.h / 2 - gap, mid = (y1 + y2) / 2
      path = `M${n(a.x)} ${n(y1)} C${n(a.x)} ${n(mid)} ${n(b.x)} ${n(mid)} ${n(b.x)} ${n(y2)}`
    }
    return { ...l, path }
  })
  return { boxes: parts.map((p) => at.get(p.id)!), edges, width, height }
}

/** Every link a scene needs: the ones it lists, plus any its steps use. A reply travels back along the same line. */
export function linksOf(scene: Pick<Scene, 'links' | 'steps'>): Move[] {
  const links: Move[] = []
  const has = (a: string, b: string) => links.some((l) => l.from === a && l.to === b)
  for (const l of scene.links) if (l.from !== l.to && !has(l.from, l.to)) links.push({ from: l.from, to: l.to })
  for (const m of scene.steps.flatMap((s) => s.moves ?? [])) {
    if (m.from !== m.to && !has(m.from, m.to) && !has(m.to, m.from)) links.push({ from: m.from, to: m.to })
  }
  return links
}
