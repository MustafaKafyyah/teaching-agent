import { Hono, type Context } from 'hono'
import { streamSSE } from 'hono/streaming'
import { z } from 'zod'
import type { Lesson, Settings } from '../shared/types.ts'
import { DEFAULT_MODEL, MODELS, usesApiKey } from './ai.ts'
import * as assess from './assess.ts'
import { get, readMaterial, run } from './db.ts'
import { HttpError } from './errors.ts'
import { conceptStates, homeView, levelFor, markStarted, roadmapView, setLevel, setStopStatus, touchEnrollment } from './progress.ts'
import { resetRoadmap, resetStop } from './reset.ts'
import { findStop, loadCurriculum } from './roadmaps.ts'
import * as teach from './teach.ts'
import { trace } from './trace.ts'
import { drawVisual, savedVisual } from './visuals.ts'

/** One local learner for now. With accounts, read the signed-in user from the request here. */
const userOf = (_c: Context) => 'local'

function settings(user: string): Settings {
  const row = get<{ data: string }>('SELECT data FROM settings WHERE user_id=?', user)
  return { model: DEFAULT_MODEL, ...(row ? JSON.parse(row.data) : {}) }
}
const modelOf = (user: string) => settings(user).model

async function body<S extends z.ZodType>(c: Context, schema: S): Promise<z.infer<S>> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) throw new HttpError(400, 'That request was not understood.')
  return parsed.data
}

const LevelIn = z.enum(['beginner', 'basics', 'experienced'])
const index = z.number().int().min(0).max(20)
const AnswerIn = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('skip') }),
  z.object({ kind: z.literal('choice'), indexes: z.array(index).max(10) }),
  z.object({ kind: z.literal('bool'), value: z.boolean() }),
  z.object({ kind: z.literal('text'), value: z.string().max(8000) }),
  z.object({
    kind: z.literal('code'), value: z.string().max(20_000),
    run: z.object({ ran: z.boolean(), passed: z.number(), total: z.number(), output: z.string().transform((s) => s.slice(0, 4000)) }),
  }),
  z.object({ kind: z.literal('sequence'), indexes: z.array(index).max(10) }),
])

export const app = new Hono()

/**
 * There is no login, so make sure other websites open in the same browser can't
 * drive this server: reject foreign host names, and require JSON for writes
 * (which browsers won't send across sites without permission).
 */
app.use('/api/*', async (c, next) => {
  const host = (c.req.header('host') ?? '').replace(/:\d+$/, '')
  if (!['localhost', '127.0.0.1'].includes(host)) throw new HttpError(403, 'This app only answers on localhost.')
  const origin = c.req.header('origin')
  if (origin !== undefined && origin !== `http://${c.req.header('host')}`) {
    throw new HttpError(403, 'Use the local app to make this request.')
  }
  c.header('Cache-Control', 'no-store')
  const mediaType = c.req.header('content-type')?.split(';')[0].trim().toLowerCase()
  if (c.req.method !== 'GET' && mediaType !== 'application/json') throw new HttpError(403, 'JSON requests only.')
  await next()
})

app.onError((e, c) => {
  if (e instanceof HttpError) return c.json({ error: e.message }, e.status)
  console.error(e)
  return c.json({ error: 'Something went wrong on the server. Try again.' }, 500)
})

app.get('/api/home', (c) => c.json(homeView(userOf(c))))
app.get('/api/settings', (c) => c.json({ ...settings(userOf(c)), models: MODELS, usesApiKey: usesApiKey() }))
app.post('/api/settings', async (c) => {
  const s = await body(c, z.object({ model: z.enum(MODELS) }))
  run('INSERT OR REPLACE INTO settings VALUES (?,?)', userOf(c), JSON.stringify(s))
  return c.json(s)
})

app.get('/api/roadmaps/:slug', async (c) => {
  const curriculum = await loadCurriculum(c.req.param('slug'))
  touchEnrollment(userOf(c), curriculum.slug)
  return c.json(roadmapView(userOf(c), curriculum))
})
app.post('/api/roadmaps/:slug/level', async (c) => {
  const curriculum = await loadCurriculum(c.req.param('slug'))
  setLevel(userOf(c), curriculum.slug, (await body(c, z.object({ level: LevelIn }))).level)
  return c.json(roadmapView(userOf(c), curriculum))
})
app.post('/api/roadmaps/:slug/placement', async (c) => {
  const { selfRating } = await body(c, z.object({ selfRating: LevelIn }))
  return c.json(await assess.startPlacement(userOf(c), modelOf(userOf(c)), c.req.param('slug'), selfRating))
})
/** Skip topics, or put skipped ones back. */
app.post('/api/roadmaps/:slug/skip', async (c) => {
  const curriculum = await loadCurriculum(c.req.param('slug'))
  const { stopIds, skip } = await body(c, z.object({ stopIds: z.array(z.string()).max(200), skip: z.boolean() }))
  for (const id of stopIds) setStopStatus(userOf(c), curriculum.slug, findStop(curriculum, id).id, skip ? 'skipped' : 'new')
  return c.json(roadmapView(userOf(c), curriculum))
})

app.post('/api/roadmaps/:slug/reset', async (c) => {
  const curriculum = await loadCurriculum(c.req.param('slug'))
  resetRoadmap(userOf(c), curriculum)
  return c.json(roadmapView(userOf(c), curriculum))
})
app.post('/api/roadmaps/:slug/stops/:stop/reset', async (c) => {
  const curriculum = await loadCurriculum(c.req.param('slug'))
  resetStop(userOf(c), curriculum, findStop(curriculum, c.req.param('stop')))
  return c.json(roadmapView(userOf(c), curriculum))
})

const at = async (c: Context) => {
  const curriculum = await loadCurriculum(c.req.param('slug')!)
  const user = userOf(c)
  return { user, model: modelOf(user), curriculum, level: levelFor(user, curriculum.slug) }
}
const stopAt = async (c: Context) => {
  const base = await at(c)
  return { ...base, stop: findStop(base.curriculum, c.req.param('stop')!) }
}

/** What's already written comes back at once; the browser asks for the rest one concept at a time. */
app.get('/api/roadmaps/:slug/stops/:stop', async (c) => {
  const { user, curriculum, level, stop } = await stopAt(c)
  markStarted(user, curriculum.slug, stop.id)
  const states = conceptStates(user)
  const lesson: Lesson = {
    stop,
    concepts: stop.concepts.map((k) => ({
      ...(readMaterial<Lesson['concepts'][number]>('lesson', k.key, level) ?? { key: k.key, title: k.title, gist: '', cards: [], check: null }),
      title: k.title,
      mastery: states.get(k.key)?.mastery ?? null,
      reused: !!readMaterial('lesson', k.key, level),
      visual: savedVisual(k.key, level),
    })),
  }
  return c.json(lesson)
})
app.post('/api/roadmaps/:slug/stops/:stop/concepts/:key{.+}', async (c) => {
  const { model, curriculum, level, stop } = await stopAt(c)
  const { deep } = await body(c, z.object({ deep: z.boolean() }))
  const concept = stop.concepts.find((k) => k.key === c.req.param('key'))
  if (!concept) throw new HttpError(404, 'That concept is not part of this topic.')
  return c.json(deep ? await teach.deepDive(model, level, concept) : await teach.conceptLesson(model, level, stop, concept, curriculum.title))
})
app.post('/api/roadmaps/:slug/stops/:stop/visuals/:key{.+}', async (c) => {
  const { model, curriculum, level, stop } = await stopAt(c)
  const { again } = await body(c, z.object({ again: z.boolean() }))
  const concept = stop.concepts.find((k) => k.key === c.req.param('key'))
  if (!concept) throw new HttpError(404, 'That concept is not part of this topic.')
  return c.json(await drawVisual(model, level, concept, curriculum.title, again))
})
app.post('/api/roadmaps/:slug/stops/:stop/test', async (c) => {
  const { user, model, curriculum, level, stop } = await stopAt(c)
  return c.json(await assess.startTest(user, model, level, curriculum.slug, stop))
})
app.post('/api/roadmaps/:slug/stops/:stop/continue', async (c) => {
  const { user, curriculum, stop } = await stopAt(c)
  // The learner chose to move on; the weak concepts stay in the review rotation.
  setStopStatus(user, curriculum.slug, stop.id, 'done')
  return c.json(roadmapView(user, curriculum))
})

app.get('/api/roadmaps/:slug/stops/:stop/chat', async (c) => {
  const { user, curriculum, stop } = await stopAt(c)
  return c.json(teach.chatHistory(user, `${curriculum.slug}/${stop.id}`))
})
app.post('/api/roadmaps/:slug/stops/:stop/chat/clear', async (c) => {
  const { user, curriculum, stop } = await stopAt(c)
  teach.clearChat(user, `${curriculum.slug}/${stop.id}`)
  return c.json([])
})
app.post('/api/roadmaps/:slug/stops/:stop/chat', async (c) => {
  const { user, model, curriculum, level, stop } = await stopAt(c)
  const { message, reading } = await body(c, z.object({ message: z.string().trim().min(1).max(8000), reading: z.string().max(200).nullable() }))
  const abort = new AbortController()
  return streamSSE(c, async (sse) => {
    sse.onAbort(() => abort.abort())
    try {
      for await (const text of teach.chat({ user, model, level, c: curriculum, stop, reading, message, signal: abort.signal })) {
        await sse.writeSSE({ event: 'text', data: JSON.stringify(text) })
      }
      await sse.writeSSE({ event: 'done', data: '""' })
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(e)
      await sse.writeSSE({ event: 'error', data: JSON.stringify(e instanceof HttpError ? e.message : 'The tutor lost its train of thought. Try again.') })
    }
  })
})

app.get('/api/roadmaps/:slug/projects/:slot', async (c) => {
  const { user, model, curriculum, level } = await at(c)
  return c.json(await teach.project(user, model, level, curriculum, c.req.param('slot')))
})
app.post('/api/roadmaps/:slug/projects/:slot', async (c) => {
  const { user, model, curriculum, level } = await at(c)
  const { submission, review } = await body(c, z.object({ submission: z.string().max(40_000), review: z.boolean() }))
  return c.json(await teach.submitProject(user, model, level, curriculum, c.req.param('slot'), submission, review))
})

/** A real HTTPS request to a site the learner names, timed step by step. */
app.post('/api/trace', async (c) => c.json(await trace((await body(c, z.object({ site: z.string().trim().min(1).max(300) }))).site)))

app.post('/api/spaced', async (c) => c.json(await assess.startSpaced(userOf(c), modelOf(userOf(c)))))

app.get('/api/assessments/:id', (c) => c.json(assess.assessment(userOf(c), c.req.param('id'))))
app.post('/api/assessments/:id/answers/:question', async (c) => {
  const answer = await body(c, AnswerIn)
  return c.json(await assess.submitAnswer(userOf(c), modelOf(userOf(c)), c.req.param('id'), c.req.param('question'), answer))
})
app.post('/api/assessments/:id/advance', async (c) => c.json(await assess.advance(userOf(c), modelOf(userOf(c)), c.req.param('id'))))
app.get('/api/assessments/:id/placement', (c) => c.json(assess.placementResult(userOf(c), c.req.param('id'))))
app.get('/api/assessments/:id/solution/:question', (c) => c.json({ code: assess.solution(userOf(c), c.req.param('id'), c.req.param('question')) }))
app.post('/api/assessments/:id/review', async (c) => {
  const { mistakes, level } = assess.mistakesFor(userOf(c), c.req.param('id'))
  return c.json(await teach.reviewFor(modelOf(userOf(c)), level, c.req.param('id'), mistakes))
})
app.post('/api/assessments/:id/retest', async (c) => c.json(await assess.startRetest(userOf(c), modelOf(userOf(c)), c.req.param('id'))))

app.all('/api/*', () => { throw new HttpError(404, 'Not found.') })
