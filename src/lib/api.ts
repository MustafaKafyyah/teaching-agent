import type {
  Answer, Assessment, ChatMessage, ConceptLesson, Grade, Home, Lesson, Level, PlacementResult, Project, ReviewMaterial, RoadmapView, Settings,
} from '../../shared/types.ts'
import type { LessonVisual, Trace } from '../../shared/visual.ts'

async function call<T>(path: string, data?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, data === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })
  } catch {
    throw new Error("Can't reach the tutor server. Check that it's still running in your terminal.")
  }
  const json = await res.json().catch(() => null)
  if (!res.ok || json === null) throw new Error(json?.error ?? "Can't reach the tutor server. Check that it's still running in your terminal.")
  return json as T
}

const e = encodeURIComponent
const stop = (slug: string, id: string) => `/roadmaps/${e(slug)}/stops/${e(id)}`

export const api = {
  home: () => call<Home>('/home'),
  settings: () => call<Settings & { models: string[]; usesApiKey: boolean }>('/settings'),
  saveSettings: (s: Settings) => call<Settings>('/settings', s),
  roadmap: (slug: string) => call<RoadmapView>(`/roadmaps/${e(slug)}`),
  setLevel: (slug: string, level: Level) => call<RoadmapView>(`/roadmaps/${e(slug)}/level`, { level }),
  placement: (slug: string, selfRating: Level) => call<Assessment>(`/roadmaps/${e(slug)}/placement`, { selfRating }),
  skip: (slug: string, stopIds: string[], skip: boolean) => call<RoadmapView>(`/roadmaps/${e(slug)}/skip`, { stopIds, skip }),
  resetRoadmap: (slug: string) => call<RoadmapView>(`/roadmaps/${e(slug)}/reset`, {}),
  resetStop: (slug: string, id: string) => call<RoadmapView>(`${stop(slug, id)}/reset`, {}),
  lesson: (slug: string, id: string) => call<Lesson>(stop(slug, id)),
  concept: (slug: string, id: string, key: string, deep = false) => call<ConceptLesson>(`${stop(slug, id)}/concepts/${e(key)}`, { deep }),
  draw: (slug: string, id: string, key: string, again = false) => call<LessonVisual>(`${stop(slug, id)}/visuals/${e(key)}`, { again }),
  trace: (site: string) => call<Trace>('/trace', { site }),
  test: (slug: string, id: string) => call<Assessment>(`${stop(slug, id)}/test`, {}),
  continueAnyway: (slug: string, id: string) => call<RoadmapView>(`${stop(slug, id)}/continue`, {}),
  chat: (slug: string, id: string) => call<ChatMessage[]>(`${stop(slug, id)}/chat`),
  clearChat: (slug: string, id: string) => call<ChatMessage[]>(`${stop(slug, id)}/chat/clear`, {}),
  spaced: () => call<Assessment>('/spaced', {}),
  assessment: (id: string) => call<Assessment>(`/assessments/${id}`),
  answer: (id: string, q: string, a: Answer) => call<Grade>(`/assessments/${id}/answers/${q}`, a),
  advance: (id: string) => call<Assessment>(`/assessments/${id}/advance`, {}),
  placementResult: (id: string) => call<PlacementResult>(`/assessments/${id}/placement`),
  solution: (id: string, q: string) => call<{ code: string }>(`/assessments/${id}/solution/${q}`),
  review: (id: string) => call<ReviewMaterial>(`/assessments/${id}/review`, {}),
  retest: (id: string) => call<Assessment>(`/assessments/${id}/retest`, {}),
  project: (slug: string, id: string) => call<Project>(`/roadmaps/${e(slug)}/projects/${id}`),
  submitProject: (slug: string, id: string, submission: string, review: boolean) => call<Project>(`/roadmaps/${e(slug)}/projects/${id}`, { submission, review }),
}

/** Sends a message to the tutor and hands back the reply as it is written. */
export async function sendChat(slug: string, id: string, message: string, reading: string | null, onText: (t: string) => void, signal: AbortSignal) {
  const res = await fetch(`/api${stop(slug, id)}/chat`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message, reading }), signal,
  }).catch((err) => { throw signal.aborted ? err : new Error("Can't reach the tutor server. Check that it's still running in your terminal.") })
  if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.error ?? "The tutor couldn't answer. Try again.")
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) throw new Error('The reply was cut off. Try again.')
    buffer += value
    const events = buffer.split('\n\n')
    buffer = events.pop()!
    for (const ev of events) {
      const type = /^event: (.*)$/m.exec(ev)?.[1]
      const data = JSON.parse(/^data: (.*)$/m.exec(ev)?.[1] ?? '""')
      if (type === 'text') onText(data)
      if (type === 'error') throw new Error(data)
      if (type === 'done') return
    }
  }
}
