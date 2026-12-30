/** The whole learning loop through the real API, with Claude and roadmap.sh replaced. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Answer, Assessment, Home, Lesson, Question, RoadmapView } from '../shared/types.ts'
import type { LessonVisual } from '../shared/visual.ts'

const asked: string[] = []
let failNext: Error | null = null
vi.mock('../server/ai.ts', async () => {
  const MODELS = ['claude-sonnet-5-6']
  return {
    MODELS, DEFAULT_MODEL: MODELS[0], usesApiKey: () => false,
    generate: async (_schema: unknown, { prompt }: { prompt: string }) => {
      asked.push(prompt)
      if (failNext) { const e = failNext; failNext = null; throw e }
      if (prompt.includes('Concepts:\n')) {
        const keys = [...prompt.matchAll(/- key: (\S+) \|/g)].map((m) => m[1])
        const n = Math.max(keys.length, Number(/Write (\d+) questions/.exec(prompt)?.[1] ?? 0))
        return { questions: Array.from({ length: n }, (_, i) => ({ type: 'true_false', truth: true, conceptKey: keys[i % keys.length], prompt: `S${i}`, explanation: 'E' })) }
      }
      if (prompt.includes('went wrong')) {
        const key = /"key": "([^"]+)"/.exec(prompt)![1]
        return { intro: 'I', items: [{ key, missed: 'M', cards: [{ heading: 'H', body: 'B' }], check: { question: 'q', options: ['a', 'b'], answer: 1, why: 'w' } }] }
      }
      if (prompt.startsWith('Teach')) return { gist: 'G', cards: [{ heading: 'H', body: 'B' }], check: { question: 'q', options: ['a', 'b', 'c'], answer: 2, why: 'w' } }
      if (prompt.startsWith('Design an animation')) return { kind: 'graph', title: `Drawing ${asked.length}`, parts: [{ id: 'a', label: 'A', icon: 'box' }, { id: 'b', label: 'B', icon: 'box' }], links: [], steps: [1, 2, 3].map((n) => ({ title: `S${n}`, note: 'N', moves: [{ from: 'a', to: 'b' }] })) }
      if (prompt.startsWith('Design')) return { title: 'P', brief: 'b', steps: ['s'], doneWhen: ['d'], language: 'python', starter: '# TODO' }
      if (prompt.startsWith('Project:')) return { passed: true, summary: 's', strengths: ['x'], improve: [] }
      return { headline: 'H', message: 'M' }
    },
  }
})

const { app } = await import('../server/app.ts')
const { db } = await import('../server/db.ts')

const topic = (id: string, label: string, y: number) => ({ id, type: 'topic', position: { x: 0, y }, width: 200, height: 49, data: { label } })
const raw = (slug: string, labels: string[]) => ({ slug, title: slug, edges: [], nodes: labels.map((l, i) => topic(`t${i}`, l, i * 200)) })
const drawings: Record<string, unknown> = {
  backend: raw('backend', ['Git', 'Caching', 'Kafka', 'Docker', 'Redis']),
  'backend-beginner': raw('backend-beginner', ['Git', 'Testing']),
  'full-stack': raw('full-stack', ['HTML', 'Git']),
  'api-design': raw('api-design', ['CORS', 'House Style']),
}
vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(drawings[/([a-z-]+)\.json/.exec(url)![1]])))

async function call<T>(path: string, data?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const res = await raw_(path, data, headers)
  const json = await res.json()
  if (!res.ok) throw new Error(`${res.status} ${json.error}`)
  return json as T
}
const raw_ = (path: string, data?: unknown, headers: Record<string, string> = {}) =>
  app.request(`http://localhost/api${path}`, {
    method: data === undefined ? 'GET' : 'POST', body: data === undefined ? undefined : JSON.stringify(data),
    headers: { host: 'localhost:8787', 'content-type': 'application/json', ...headers },
  })

const answerAll = async (a: Assessment, value: (q: Question) => boolean) => {
  for (const { question, grade } of a.questions) {
    if (!grade) await call(`/assessments/${a.id}/answers/${question.id}`, { kind: 'bool', value: value(question) } satisfies Answer)
  }
  return call<Assessment>(`/assessments/${a.id}/advance`, {})
}
const start = (slug = 'backend', stop = 't0') => call<Assessment>(`/roadmaps/${slug}/stops/${stop}/test`, {})

beforeEach(() => {
  asked.length = 0
  failNext = null
  for (const t of ['enrollments', 'stop_progress', 'concept_state', 'assessments', 'projects', 'chats', 'material', 'settings']) db.exec(`DELETE FROM ${t}`)
})

describe('tests', () => {
  it('passes, unlocks the next topic, and schedules the concept', async () => {
    const done = await answerAll(await start(), () => true)
    expect(done).toMatchObject({ finished: true, followUp: null, verdict: { ready: true, score: 1 } })
    const map = await call<RoadmapView>('/roadmaps/backend')
    expect(map.stops[0].status).toBe('done')
    expect(map.nextStopId).toBe('t1')
    expect(await call('/home')).toMatchObject({ due: 0, learned: 1 })
  })

  it('adds follow-up questions only when shaky, then recommends a review and still lets you continue', async () => {
    const a = await start()
    const wrong = new Set(a.questions.slice(0, 2).map((q) => q.question.id))
    const more = await answerAll(a, (q) => !wrong.has(q.id))
    expect(more.finished).toBe(false)
    expect(more.followUp).toBe('Git')
    expect(more.questions.length).toBe(a.questions.length + 1)

    const done = await answerAll(more, () => false)
    expect(done.verdict?.ready).toBe(false)
    expect((await call<RoadmapView>('/roadmaps/backend')).stops[0].status).toBe('review')

    const review = await call<{ items: { key: string }[] }>(`/assessments/${a.id}/review`, {})
    expect(review.items[0].key).toBe('git')
    const retest = await call<Assessment>(`/assessments/${a.id}/retest`, {})
    expect(retest.kind).toBe('retest')
    expect((await answerAll(retest, () => true)).verdict?.ready).toBe(true)
    expect((await call<RoadmapView>('/roadmaps/backend')).stops[0].status).toBe('done')
  })

  it('goes straight to a review when nearly everything was wrong', async () => {
    const done = await answerAll(await start(), () => false)
    expect(done).toMatchObject({ finished: true, followUp: null, verdict: { ready: false } })
    expect((await call<RoadmapView>('/roadmaps/backend/stops/t0/continue', {})).stops[0].status).toBe('done')
  })

  it('resumes a half-finished test and never regrades an answer', async () => {
    const a = await start()
    const q = a.questions[0].question.id
    await call(`/assessments/${a.id}/answers/${q}`, { kind: 'bool', value: true })
    expect(await call(`/assessments/${a.id}/answers/${q}`, { kind: 'bool', value: false })).toMatchObject({ score: 1 })
    const again = await start()
    expect(again.id).toBe(a.id)
    expect(again.questions[0].grade?.score).toBe(1)
    await expect(call(`/assessments/${a.id}/advance`, {})).rejects.toThrow('Answer every question')
  })

  it('writes one test when two are requested together', async () => {
    const [a, b] = await Promise.all([start(), start()])
    expect(a.id).toBe(b.id)
    expect(asked).toHaveLength(1)
  })

  it('keeps the result when the closing message cannot be written', async () => {
    const a = await start()
    for (const { question } of a.questions) await call(`/assessments/${a.id}/answers/${question.id}`, { kind: 'bool', value: true })
    failNext = new Error('down')
    expect((await call<Assessment>(`/assessments/${a.id}/advance`, {})).verdict).toMatchObject({ ready: true, headline: "You're ready to move on" })
  })

  it('rejects the wrong kind of answer', async () => {
    const a = await start()
    await expect(call(`/assessments/${a.id}/answers/${a.questions[0].question.id}`, { kind: 'text', value: 'x' })).rejects.toThrow('400')
  })
})

describe('sharing across roadmaps', () => {
  it('reuses a lesson and the progress made elsewhere', async () => {
    await call('/roadmaps/backend/stops/t0/concepts/git', { deep: false })
    await answerAll(await start(), () => true)
    asked.length = 0
    const lesson = await call<{ concepts: { reused: boolean; mastery: number; gist: string }[] }>('/roadmaps/full-stack/stops/t1')
    expect(lesson.concepts[0]).toMatchObject({ reused: true, gist: 'G', mastery: 1 })
    expect(asked).toHaveLength(0)
    expect((await call<RoadmapView>('/roadmaps/full-stack')).stops[1]).toMatchObject({ known: 1, status: 'started' })
  })
})

describe('placement', () => {
  it('sets a level and suggests topics to skip, without filling the review queue', async () => {
    const a = await call<Assessment>('/roadmaps/backend/placement', { selfRating: 'basics' })
    expect(a.questions).toHaveLength(5)
    await answerAll(a, () => true)
    const r = await call<{ level: string; skippable: { stopId: string }[] }>(`/assessments/${a.id}/placement`)
    expect(r.level).toBe('experienced')
    expect(r.skippable).toHaveLength(5)
    const map = await call<RoadmapView>('/roadmaps/backend/skip', { stopIds: ['t0', 't1'], skip: true })
    expect(map).toMatchObject({ nextStopId: 't2', placementDone: true, level: 'experienced' })
    expect(await call('/home')).toMatchObject({ due: 0, nextDueAt: null })
  })
})

describe('placement level', () => {
  it('never drops someone below the experience they told us about', async () => {
    const a = await call<Assessment>('/roadmaps/backend/placement', { selfRating: 'experienced' })
    await answerAll(a, () => false)
    expect(await call(`/assessments/${a.id}/placement`)).toMatchObject({ level: 'experienced', skippable: [] })
  })
})

describe('spaced review', () => {
  it('brings back what is due and reschedules it', async () => {
    await answerAll(await start(), () => true)
    await expect(call('/spaced', {})).rejects.toThrow('Nothing is due')
    db.exec('UPDATE concept_state SET due_at=1')
    expect(await call('/home')).toMatchObject({ due: 1 })
    expect((await answerAll(await call<Assessment>('/spaced', {}), () => true)).finished).toBe(true)
    expect(await call('/home')).toMatchObject({ due: 0 })
    expect(db.prepare('SELECT box FROM concept_state').get()).toMatchObject({ box: 2 })
  })
})

describe('starting over', () => {
  const count = (sql: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${sql}`).get() as { n: number }).n
  const map = (slug = 'backend') => call<RoadmapView>(`/roadmaps/${slug}`)
  // Conversations left over from when there was a tutor chat.
  const oldChat = (thread: string) => db.prepare('INSERT INTO chats VALUES (?,?,?)').run('local', thread, '[]')

  it('resets one stop and leaves the others alone', async () => {
    oldChat('backend/t0')
    await call('/roadmaps/backend/stops/t0/concepts/git', { deep: false })
    const failed = await answerAll(await start(), () => false)
    await call(`/assessments/${failed.id}/review`, {})
    await answerAll(await start('backend', 't1'), () => true)
    const after = await call<RoadmapView>('/roadmaps/backend/stops/t0/reset', {})
    expect(after.stops[0]).toMatchObject({ status: 'new', mastery: 0, known: 0, reviewId: null })
    expect(after.stops[1]).toMatchObject({ status: 'done', mastery: 1 })
    expect(after.nextStopId).toBe('t0')
    expect(count('chats')).toBe(0)
    await expect(call(`/assessments/${failed.id}`)).rejects.toThrow('no longer exists')
    expect(count("material WHERE kind='review'")).toBe(0)
    expect(count("material WHERE kind='lesson'")).toBe(1)
  })

  it('makes a stop new again even if the placement quiz had marked it known', async () => {
    await answerAll(await call<Assessment>('/roadmaps/backend/placement', { selfRating: 'basics' }), () => true)
    await call('/roadmaps/backend/stops/t0')
    const after = await call<RoadmapView>('/roadmaps/backend/stops/t0/reset', {})
    expect(after.stops.map((s) => s.known)).toEqual([0, 1, 1, 1, 1])
    expect(after.placementDone).toBe(true)
  })

  it('resets a whole roadmap back to the first question', async () => {
    await answerAll(await call<Assessment>('/roadmaps/backend/placement', { selfRating: 'basics' }), () => true)
    await answerAll(await start(), () => true)
    await call('/roadmaps/backend/projects/p1')
    oldChat('backend/t0')
    oldChat('full-stack/t0')
    await answerAll(await start('full-stack', 't0'), () => true)
    const after = await call<RoadmapView>('/roadmaps/backend/reset', {})
    expect(after).toMatchObject({ placementDone: false, level: null, nextStopId: 't0' })
    expect(after.stops.every((s) => s.status === 'new' && s.mastery === 0)).toBe(true)
    expect(after.projects[0]).toMatchObject({ started: false, done: false })
    expect((await map('full-stack')).stops[0]).toMatchObject({ status: 'done', mastery: 1 })
    expect([count('chats'), count('assessments'), count('concept_state')]).toEqual([1, 1, 1])
    const home = await call<{ roadmaps: { slug: string; started: boolean }[] }>('/home')
    expect(home.roadmaps.find((r) => r.slug === 'backend')!.started).toBe(false)
  })

  it('keeps a shared idea that was also tested on another roadmap', async () => {
    await answerAll(await start('backend', 't0'), () => true)
    await answerAll(await start('full-stack', 't1'), () => true)
    expect((await call<RoadmapView>('/roadmaps/backend/reset', {})).stops[0]).toMatchObject({ status: 'new', known: 1 })
    expect((await map('full-stack')).stops[1]).toMatchObject({ status: 'done', known: 1 })
    expect((await call<RoadmapView>('/roadmaps/full-stack/reset', {})).stops[1]).toMatchObject({ status: 'new', known: 0 })
  })

  it('drops an unfinished spaced review of forgotten ideas', async () => {
    await answerAll(await start(), () => true)
    db.exec('UPDATE concept_state SET due_at=1')
    const spaced = await call<Assessment>('/spaced', {})
    await call('/roadmaps/backend/stops/t0/reset', {})
    await expect(call(`/assessments/${spaced.id}`)).rejects.toThrow('no longer exists')
    expect(await call('/home')).toMatchObject({ due: 0, learned: 0 })
  })

  it('does not let a test that was still being marked bring progress back', async () => {
    const a = await start()
    for (const { question } of a.questions) await call(`/assessments/${a.id}/answers/${question.id}`, { kind: 'bool', value: true })
    const marking = call(`/assessments/${a.id}/advance`, {}).catch((e: Error) => e.message)
    while (!asked.at(-1)!.startsWith('Decision')) await Promise.resolve()
    await call('/roadmaps/backend/stops/t0/reset', {})
    const outcome = await marking
    expect(outcome).toContain('no longer exists')
    expect((await map()).stops[0]).toMatchObject({ status: 'new', mastery: 0 })
    expect(count('assessments')).toBe(0)
  })

  it('keeps a separate place on each version of a roadmap, sharing what was learned', async () => {
    const versions = { friendly: 'backend-beginner', detailed: 'backend' }
    await answerAll(await start('backend-beginner'), () => true)
    expect(await call<RoadmapView>('/roadmaps/backend-beginner')).toMatchObject({ versions, stops: [{ status: 'done' }, { status: 'new' }] })
    const detailed = await call<RoadmapView>('/roadmaps/backend')
    expect(detailed.versions).toEqual(versions)
    expect(detailed.stops[0]).toMatchObject({ status: 'new', known: 1 })
    expect((await call<RoadmapView>('/roadmaps/full-stack')).versions).toBeNull()
    await call('/roadmaps/backend/reset', {})
    expect((await call<RoadmapView>('/roadmaps/backend-beginner')).stops[0].status).toBe('done')
    const pairs = (await call<Home>('/home')).roadmaps.filter((r) => r.friendlyOf).map((r) => [r.slug, r.friendlyOf])
    expect(pairs).toEqual([['backend-beginner', 'backend'], ['devops-beginner', 'devops']])
  })
  it('refuses stops and roadmaps that do not exist', async () => {
    await expect(call('/roadmaps/backend/stops/nope/reset', {})).rejects.toThrow('404')
    await expect(call('/roadmaps/nope/reset', {})).rejects.toThrow('404')
  })
})

describe('visuals', () => {
  const lesson = (stop: string) => call<Lesson>(`/roadmaps/api-design/stops/${stop}`)
  const draw = (stop: string, key: string, again = false) => call<LessonVisual>(`/roadmaps/api-design/stops/${stop}/visuals/${encodeURIComponent(key)}`, { again })
  it('shows a hand-made one at once, without asking the tutor', async () => {
    expect((await lesson('t0')).concepts[0].visual).toMatchObject({ drawn: false, visual: { title: 'What CORS checks' } })
    expect((await draw('t0', 'cors', true)).drawn).toBe(false)
    expect(asked).toHaveLength(0)
  })
  it('draws one on request, keeps it, and draws another only when asked', async () => {
    const [idea] = (await lesson('t1')).concepts
    expect(idea.visual).toBeNull()
    const one = await draw('t1', idea.key)
    expect(one).toMatchObject({ drawn: true, visual: { kind: 'graph' } })
    expect(await draw('t1', idea.key)).toEqual(one)
    expect((await lesson('t1')).concepts[0].visual).toEqual(one)
    expect(asked).toHaveLength(1)
    const two = await draw('t1', idea.key, true)
    expect(two).not.toEqual(one)
    failNext = new Error('nope')
    await expect(draw('t1', idea.key, true)).rejects.toThrow()
    expect((await lesson('t1')).concepts[0].visual).toEqual(two)
  })
  it('refuses ideas from elsewhere and private sites', async () => {
    await expect(draw('t1', 'cors')).rejects.toThrow('404')
    await expect(call('/trace', { site: 'localhost' })).rejects.toThrow('400')
    expect((await raw_('/trace', { site: 'example.com' }, { origin: 'https://evil.example' })).status).toBe(403)
  })
})

describe('projects', () => {
  it('saves drafts, refuses the untouched starter, and completes', async () => {
    await call('/roadmaps/backend/projects/p1')
    await expect(call('/roadmaps/backend/projects/p1', { submission: '# TODO ', review: true })).rejects.toThrow('still the starter')
    await call('/roadmaps/backend/projects/p1', { submission: 'draft', review: false })
    expect(await call('/roadmaps/backend/projects/p1')).toMatchObject({ submission: 'draft', feedback: null })
    await call('/roadmaps/backend/projects/p1', { submission: 'work', review: true })
    expect((await call<RoadmapView>('/roadmaps/backend')).projects[0]).toMatchObject({ id: 'p1', done: true, afterStopId: 't3' })
  })
})

describe('protection from other websites', () => {
  it.each(['null', 'https://example.org', 'http://localhost:9999'])('rejects unrelated origin %s', async (origin) => {
    expect((await raw_('/settings', {}, { origin })).status).toBe(403)
  })

  it.each(['localhost:5173', 'localhost:8787', '127.0.0.1:8787'])('accepts its own page at %s', async (host) => {
    expect((await raw_('/settings', { model: 'claude-sonnet-5-6' }, { host, origin: `http://${host}` })).status).toBe(200)
  })

  it('keeps local settings responses out of browser caches', async () => {
    const res = await raw_('/settings', undefined, { origin: 'http://localhost:8787' })
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({ model: expect.any(String), models: expect.any(Array), usesApiKey: false })
  })

  it('requires the JSON media type and permits charset parameters', async () => {
    expect((await raw_('/settings', {}, { 'content-type': 'application/jsonp' })).status).toBe(403)
    expect((await raw_('/settings', {}, { 'content-type': 'application/json; charset=utf-8' })).status).toBe(400)
  })

  it('refuses foreign hosts and non-JSON writes', async () => {
    expect((await raw_('/home', undefined, { host: 'evil.example' })).status).toBe(403)
    expect((await raw_('/spaced', {}, { 'content-type': 'text/plain' })).status).toBe(403)
  })
})
