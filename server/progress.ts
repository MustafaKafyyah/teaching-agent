/** What the learner knows, and when to bring it back. */
import type { Concept, ConceptResult, Curriculum, Home, Level, ProjectSlot, RoadmapView, StopStatus } from '../shared/types.ts'
import { all, get, run } from './db.ts'
import { ROADMAPS, savedCurriculum, versionsOf } from './roadmaps.ts'

export const KNOWN = 0.7
const DAY = 86_400_000
/** Days until a concept comes back, growing each time it is remembered. */
export const INTERVALS = [1, 3, 7, 16, 35, 90]
const STOPS_PER_PROJECT = 4

export interface ConceptState { key: string; title: string; context: string; mastery: number; box: number; due_at: number | null; missed: string }

export function nextSchedule(prev: { mastery: number; box: number } | null, score: number, now: number) {
  const mastery = prev ? prev.mastery * 0.4 + score * 0.6 : score
  const box = score >= KNOWN ? Math.min(prev ? prev.box + 1 : 1, INTERVALS.length - 1) : 0
  return { mastery, box, dueAt: now + INTERVALS[box] * DAY }
}

export const conceptStates = (user: string) =>
  new Map(all<ConceptState>('SELECT * FROM concept_state WHERE user_id=?', user).map((c) => [c.key, c]))

/** Placement answers count as knowledge but are not put into the review rotation. */
export function recordConcepts(user: string, results: ConceptResult[], concepts: Concept[], schedule = true) {
  const states = conceptStates(user)
  for (const r of results) {
    const concept = concepts.find((c) => c.key === r.key)
    if (!concept) continue
    const prev = states.get(r.key) ?? null
    const next = nextSchedule(prev, r.score, Date.now())
    run(
      'INSERT OR REPLACE INTO concept_state (user_id,key,title,context,mastery,box,due_at,missed) VALUES (?,?,?,?,?,?,?,?)',
      user, r.key, concept.title, concept.context, next.mastery,
      schedule ? next.box : (prev?.box ?? 0), schedule ? next.dueAt : (prev?.due_at ?? null), JSON.stringify(r.missed.slice(0, 3)),
    )
  }
}

export const dueConcepts = (user: string, limit: number) =>
  all<ConceptState>('SELECT * FROM concept_state WHERE user_id=? AND due_at<=? ORDER BY mastery, due_at LIMIT ?', user, Date.now(), limit)

export interface Enrollment { level: Level | null; placement_done: number; last_opened: number }
export const enrollment = (user: string, slug: string) =>
  get<Enrollment>('SELECT level, placement_done, last_opened FROM enrollments WHERE user_id=? AND slug=?', user, slug)

export function touchEnrollment(user: string, slug: string) {
  run(`INSERT INTO enrollments (user_id,slug,last_opened) VALUES (?,?,?)
       ON CONFLICT (user_id,slug) DO UPDATE SET last_opened=excluded.last_opened`, user, slug, Date.now())
}
export function setLevel(user: string, slug: string, level: Level) {
  touchEnrollment(user, slug)
  run('UPDATE enrollments SET level=?, placement_done=1 WHERE user_id=? AND slug=?', level, user, slug)
}
export const levelFor = (user: string, slug: string): Level => enrollment(user, slug)?.level ?? 'beginner'

const statuses = (user: string, slug: string) =>
  new Map(all<{ stop_id: string; status: StopStatus }>('SELECT stop_id, status FROM stop_progress WHERE user_id=? AND slug=?', user, slug).map((r) => [r.stop_id, r.status]))

export function setStopStatus(user: string, slug: string, stopId: string, status: StopStatus) {
  run('INSERT OR REPLACE INTO stop_progress VALUES (?,?,?,?)', user, slug, stopId, status)
}
/** Opening a lesson must not undo a finished topic. */
export function markStarted(user: string, slug: string, stopId: string) {
  run("INSERT OR IGNORE INTO stop_progress VALUES (?,?,?,'started')", user, slug, stopId)
}

const finished = (s: StopStatus | undefined) => s === 'done' || s === 'skipped'

export function projectSlots(user: string, c: Curriculum): ProjectSlot[] {
  const saved = new Map(all<{ slot: string; data: string }>('SELECT slot, data FROM projects WHERE user_id=? AND slug=?', user, c.slug).map((r) => [r.slot, JSON.parse(r.data)]))
  const slots: ProjectSlot[] = []
  for (let i = 0; i < c.stops.length; i += STOPS_PER_PROJECT) {
    const group = c.stops.slice(i, i + STOPS_PER_PROJECT)
    // A short tail joins no project of its own.
    if (group.length < 2) break
    const id = `p${i / STOPS_PER_PROJECT + 1}`
    slots.push({ id, afterStopId: group.at(-1)!.id, stopIds: group.map((s) => s.id), started: saved.has(id), done: !!saved.get(id)?.feedback?.passed })
  }
  return slots
}

export function roadmapView(user: string, c: Curriculum): RoadmapView {
  const known = conceptStates(user)
  const status = statuses(user, c.slug)
  const e = enrollment(user, c.slug)
  const lastTest = new Map(all<{ stop_id: string; id: string }>(
    "SELECT stop_id, id FROM assessments WHERE user_id=? AND slug=? AND finished=1 AND kind IN ('test','retest') ORDER BY created_at", user, c.slug,
  ).map((r) => [r.stop_id, r.id]))
  const stops = c.stops.map((s) => {
    const mastery = s.concepts.map((k) => known.get(k.key)?.mastery ?? 0)
    return {
      ...s,
      status: status.get(s.id) ?? ('new' as const),
      mastery: mastery.reduce((a, b) => a + b, 0) / mastery.length,
      known: mastery.filter((m) => m >= KNOWN).length,
      reviewId: status.get(s.id) === 'review' ? (lastTest.get(s.id) ?? null) : null,
    }
  })
  return {
    slug: c.slug, title: c.title, description: c.description, url: c.url, versions: versionsOf(c.slug),
    level: e?.level ?? null, placementDone: !!e?.placement_done, stops,
    projects: projectSlots(user, c),
    nextStopId: stops.find((s) => !finished(s.status))?.id ?? null,
  }
}

export function homeView(user: string): Home {
  const known = conceptStates(user)
  const roadmaps = ROADMAPS.map(({ slug, title, friendlyOf }) => {
    const c = savedCurriculum(slug)
    const status = statuses(user, slug)
    const next = c?.stops.find((s) => !finished(status.get(s.id)))
    const keys = c?.stops.flatMap((s) => s.concepts.map((k) => k.key)) ?? []
    return {
      slug, title, friendlyOf: friendlyOf ?? null, loaded: !!c, started: status.size > 0 || !!enrollment(user, slug)?.placement_done,
      total: c?.stops.length ?? 0, done: c?.stops.filter((s) => finished(status.get(s.id))).length ?? 0,
      concepts: keys.length, known: keys.filter((k) => (known.get(k)?.mastery ?? 0) >= KNOWN).length,
      lastOpened: enrollment(user, slug)?.last_opened ?? null,
      nextStop: next ? { id: next.id, title: next.title } : null,
    }
  })
  const states = [...known.values()]
  const upcoming = states.map((s) => s.due_at).filter((d): d is number => d !== null && d > Date.now()).sort((a, b) => a - b)
  return {
    roadmaps, due: states.filter((s) => s.due_at !== null && s.due_at <= Date.now()).length,
    nextDueAt: upcoming[0] ?? null, learned: states.filter((s) => s.mastery >= KNOWN).length,
  }
}
