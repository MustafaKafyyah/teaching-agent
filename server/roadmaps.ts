import type { Curriculum, Stop } from '../shared/types.ts'
import { buildCurriculum, type RawRoadmap } from './curriculum.ts'
import { get, run } from './db.ts'
import { HttpError } from './errors.ts'

/**
 * Only names for the home page; everything else comes from roadmap.sh when first opened.
 * `friendlyOf` marks a shorter, beginner friendly version of another roadmap. roadmap.sh only has these two.
 */
export const ROADMAPS: { slug: string; title: string; friendlyOf?: string }[] = [
  { slug: 'ai-engineer', title: 'AI Engineer' },
  { slug: 'machine-learning', title: 'Machine Learning' },
  { slug: 'backend', title: 'Backend' },
  { slug: 'backend-beginner', title: 'Backend Beginner', friendlyOf: 'backend' },
  { slug: 'ai-data-scientist', title: 'AI and Data Scientist' },
  { slug: 'data-engineer', title: 'Data Engineer' },
  { slug: 'full-stack', title: 'Full Stack' },
  { slug: 'forward-deployed-engineer', title: 'Forward Deployed Engineer' },
  { slug: 'api-design', title: 'API Design' },
  { slug: 'ai-agents', title: 'AI Agents' },
  { slug: 'kubernetes', title: 'Kubernetes' },
  { slug: 'devops', title: 'DevOps' },
  { slug: 'devops-beginner', title: 'DevOps Beginner', friendlyOf: 'devops' },
]

/** Both versions of a roadmap, if it has two. */
export function versionsOf(slug: string): { friendly: string; detailed: string } | null {
  const pair = ROADMAPS.find((r) => r.friendlyOf && (r.slug === slug || r.friendlyOf === slug))
  return pair ? { friendly: pair.slug, detailed: pair.friendlyOf! } : null
}

const cache = new Map<string, Curriculum>()

/** The curriculum, if it is already saved on this machine. */
export function savedCurriculum(slug: string): Curriculum | null {
  if (cache.has(slug)) return cache.get(slug)!
  const row = get<{ raw: string }>('SELECT raw FROM roadmaps WHERE slug=?', slug)
  if (!row) return null
  const c = buildCurriculum(JSON.parse(row.raw))
  cache.set(slug, c)
  return c
}

export async function loadCurriculum(slug: string): Promise<Curriculum> {
  if (!ROADMAPS.some((r) => r.slug === slug)) throw new HttpError(404, 'That roadmap is not in this app.')
  const saved = savedCurriculum(slug)
  if (saved) return saved

  let raw: RawRoadmap
  try {
    const res = await fetch(`https://roadmap.sh/${slug}.json`, { signal: AbortSignal.timeout(20_000) })
    if (!res.ok) throw new Error(`status ${res.status}`)
    raw = (await res.json()) as RawRoadmap
    if (!Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) throw new Error('unexpected format')
  } catch (e) {
    throw new HttpError(502, `Couldn't download this roadmap from roadmap.sh (${(e as Error).message}). Check your connection and try again.`)
  }
  const curriculum = buildCurriculum(raw)
  if (!curriculum.stops.length) throw new HttpError(502, 'roadmap.sh returned a roadmap with no topics in it.')
  run('INSERT OR REPLACE INTO roadmaps VALUES (?,?,?)', slug, JSON.stringify(raw), Date.now())
  cache.set(slug, curriculum)
  return curriculum
}

export function findStop(c: Curriculum, stopId: string): Stop {
  const stop = c.stops.find((s) => s.id === stopId)
  if (!stop) throw new HttpError(404, 'That topic is not on this roadmap any more.')
  return stop
}
