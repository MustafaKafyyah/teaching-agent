/** Starting over: one stop, or a whole roadmap. Lessons already written are kept, because they aren't progress. */
import type { AssessmentKind, Curriculum, Stop } from '../shared/types.ts'
import { all, db, run } from './db.ts'

interface Taken { id: string; kind: AssessmentKind; slug: string | null; stop_id: string | null; finished: number; data: string }
interface Stored { concepts: { key: string }[]; verdict: { concepts: { key: string; score: number }[] } | null }

function together(work: () => void) {
  db.exec('BEGIN')
  try { work(); db.exec('COMMIT') } catch (e) { db.exec('ROLLBACK'); throw e }
}

function forgetTests(user: string, stops: Stop[], mine: (t: Taken) => boolean, proves: (t: Taken) => boolean) {
  const taken = all<Taken>('SELECT id, kind, slug, stop_id, finished, data FROM assessments WHERE user_id=?', user)
  const forget = new Set(stops.flatMap((s) => s.concepts.map((k) => k.key)))
  // Ideas are shared between roadmaps: one that was also tested somewhere else stays known.
  for (const t of taken) {
    if (mine(t) || !t.finished || !proves(t)) continue
    for (const r of (JSON.parse(t.data) as Stored).verdict?.concepts ?? []) if (t.kind !== 'placement' || r.score >= 0.99) forget.delete(r.key)
  }
  for (const key of forget) run('DELETE FROM concept_state WHERE user_id=? AND key=?', user, key)
  for (const t of taken) {
    // A half-finished spaced review would bring the forgotten ideas straight back.
    const stale = t.kind === 'spaced' && !t.finished && (JSON.parse(t.data) as Stored).concepts.some((k) => forget.has(k.key))
    if (!mine(t) && !stale) continue
    run('DELETE FROM assessments WHERE id=? AND user_id=?', t.id, user)
    run("DELETE FROM material WHERE kind='review' AND key=?", t.id)
  }
}

export function resetStop(user: string, c: Curriculum, stop: Stop) {
  together(() => {
    forgetTests(user, [stop],
      (t) => t.slug === c.slug && t.stop_id === stop.id,
      // This roadmap's own placement quiz doesn't count, or the stop could never go back to new.
      (t) => t.kind !== 'spaced' && !(t.kind === 'placement' && t.slug === c.slug))
    run('DELETE FROM stop_progress WHERE user_id=? AND slug=? AND stop_id=?', user, c.slug, stop.id)
    run('DELETE FROM chats WHERE user_id=? AND thread=?', user, `${c.slug}/${stop.id}`)
  })
}

export function resetRoadmap(user: string, c: Curriculum) {
  together(() => {
    forgetTests(user, c.stops, (t) => t.slug === c.slug, (t) => t.kind !== 'spaced')
    for (const table of ['stop_progress', 'projects', 'enrollments']) run(`DELETE FROM ${table} WHERE user_id=? AND slug=?`, user, c.slug)
    run('DELETE FROM chats WHERE user_id=? AND substr(thread, 1, ?)=?', user, c.slug.length + 1, `${c.slug}/`)
  })
}
