import { lazy, Suspense, useEffect, useState } from 'react'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, Layers, MessageCircle, PencilRuler, Play, RotateCw, Sparkles, X } from 'lucide-react'
import { Link, useLocation } from 'wouter'
import type { ConceptLesson, Lesson, LessonConcept } from '../../shared/types.ts'
import { Chat } from '../components/Chat.tsx'
import { QuickCheck } from '../components/QuickCheck.tsx'
import { Button, Markdown, Meter, Notice, Problem, useFocusOn, Working } from '../components/ui.tsx'
import { api } from '../lib/api.ts'

const VisualView = lazy(() => import('../visuals/VisualView.tsx'))

type StepOf = number | 'picture' | 'check'

export function LessonPage({ slug, stopId }: { slug: string; stopId: string }) {
  const { data, error, refetch } = useQuery({ queryKey: ['lesson', slug, stopId], queryFn: () => api.lesson(slug, stopId), staleTime: 0, gcTime: 0 })
  if (error) return <Problem error={error} retry={() => void refetch()} back={`/r/${slug}`} />
  if (!data) return <main className="page" aria-busy="true" />
  return <LessonView slug={slug} lesson={data} />
}

function LessonView({ slug, lesson }: { slug: string; lesson: Lesson }) {
  const { stop } = lesson
  const [, go] = useLocation()
  const cache = useQueryClient()
  // `card` counts through a concept's steps: its cards, its picture if it has one, then its quick check.
  const [at, setAt] = useState({ concept: 0, card: 0, deep: false })
  const [chat, setChat] = useState(() => window.matchMedia('(min-width: 1080px)').matches)

  // Each idea is written separately, so the first is readable while the rest are on the way.
  const parts = useQueries({
    queries: lesson.concepts.map((c, i) => ({
      queryKey: ['concept', slug, stop.id, c.key],
      queryFn: () => api.concept(slug, stop.id, c.key),
      initialData: c.reused ? (c as ConceptLesson) : undefined,
      staleTime: Infinity,
      // Two ahead is enough to never wait, without writing what may not be read.
      enabled: i <= at.concept + 2,
    })),
  })
  const meta = lesson.concepts[at.concept]
  const deepQuery = useQuery({ queryKey: ['deep', slug, stop.id, meta.key], queryFn: () => api.concept(slug, stop.id, meta.key, true), enabled: at.deep, staleTime: Infinity })
  const query = at.deep ? deepQuery : parts[at.concept]
  const data = query.data
  // Drawing one costs a call to the tutor, so it only happens when asked. Hand-made ones are simply there.
  const [asked, setAsked] = useState<string[]>([])
  const picture = useQuery({
    queryKey: ['visual', slug, stop.id, meta.key], queryFn: () => api.draw(slug, stop.id, meta.key), initialData: meta.visual ?? undefined,
    enabled: asked.includes(meta.key), staleTime: Infinity,
  })
  const redraw = useMutation({
    mutationFn: (key: string) => api.draw(slug, stop.id, key, true),
    onSuccess: (v, key) => cache.setQueryData(['visual', slug, stop.id, key], v),
  })
  const hasPicture = (c: LessonConcept) => !!c.visual || asked.includes(c.key)
  const stepsOf = (c: LessonConcept, l: ConceptLesson | undefined, deep = false): StepOf[] => !l ? [] : [
    ...l.cards.map((_, i) => i).flatMap((i): StepOf[] => (i === 0 && !deep && hasPicture(c) ? [i, 'picture'] : [i])),
    ...(l.check ? ['check' as const] : []),
  ]
  const steps = stepsOf(meta, data, at.deep)
  const step = steps[Math.min(at.card, steps.length - 1)]
  const lastConcept = at.concept === lesson.concepts.length - 1
  const lastStep = !!data && at.card >= steps.length - 1
  const see = () => { if (!meta.visual) setAsked([...asked, meta.key]); setAt({ ...at, card: 1 }) }
  const focus = useFocusOn<HTMLDivElement>(`${at.concept}/${at.card}/${at.deep}`)

  const testPath = `/r/${slug}/t/${encodeURIComponent(stop.id)}`
  const next = () => {
    if (!lastStep) setAt({ ...at, card: at.card + 1 })
    else if (at.deep) setAt({ concept: at.concept, card: Math.max(0, stepsOf(meta, parts[at.concept].data).filter((s) => s !== 'check').length - 1), deep: false })
    else if (lastConcept) go(testPath)
    else setAt({ concept: at.concept + 1, card: 0, deep: false })
  }
  const back = () => {
    if (at.card > 0) setAt({ ...at, card: at.card - 1 })
    else if (at.deep) setAt({ ...at, deep: false })
    else if (at.concept > 0) {
      const before = stepsOf(lesson.concepts[at.concept - 1], parts[at.concept - 1].data)
      setAt({ concept: at.concept - 1, card: Math.max(0, before.length - 1), deep: false })
    }
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, .cm-editor') || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'ArrowRight' && data && !(lastStep && lastConcept)) next()
      if (e.key === 'ArrowLeft') back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  // Have the test ready by the time the last idea has been read.
  useEffect(() => {
    if (lastConcept && data) void cache.prefetchQuery({ queryKey: ['test', slug, stop.id], queryFn: () => api.test(slug, stop.id), staleTime: Infinity })
  }, [lastConcept, !!data]) // eslint-disable-line

  const fraction = (at.concept + (steps.length ? Math.min(at.card, steps.length) / steps.length : 0)) / lesson.concepts.length
  return (
    <div className={`focus lesson ${chat ? 'with-chat' : ''}`}>
      <header className="focus-bar">
        <Link href={`/r/${slug}`} className="icon-btn" aria-label="Back to the map"><X size={24} /></Link>
        <Meter value={fraction} label="Lesson progress" />
        <button type="button" className="chat-toggle" aria-pressed={chat} onClick={() => setChat(!chat)}><MessageCircle size={20} />Ask Roadie</button>
      </header>
      <nav className="concepts" aria-label="Ideas in this lesson">
        {lesson.concepts.map((c, i) => (
          <button key={c.key} type="button" aria-current={i === at.concept ? 'step' : undefined} className={i < at.concept ? 'past' : ''} onClick={() => setAt({ concept: i, card: 0, deep: false })}>
            {i < at.concept && <Check size={16} />}{c.title}
          </button>
        ))}
      </nav>
      <main className="lesson-main">
        {query.error ? <Problem error={query.error} retry={() => void query.refetch()} /> : !data ? (
          <Working title={at.deep ? `Digging into ${meta.title}` : `Writing up ${meta.title}`} lines={at.deep ? ['Working out what happens underneath.', 'Finding the trade-offs and common mistakes.', 'Putting it in order.'] : ['Finding a good example.', 'Cutting it down to what matters.']} />
        ) : (
          <div className="card" key={`${at.concept}/${at.card}/${at.deep}`} ref={focus} tabIndex={-1}>
            {step === 'check' ? <QuickCheck check={data.check!} /> : step === 'picture' ? (
              picture.error ? <Problem error={picture.error} retry={() => void picture.refetch()} />
                : !picture.data || redraw.isPending ? <Working title={`Drawing ${meta.title}`} lines={['Choosing how to show it.', 'Placing the pieces.', 'Working out what moves when.']} />
                : (
                  <Suspense fallback={<div className="picture-wait" />}>
                    <h2>{picture.data.visual.title}</h2>
                    <VisualView key={picture.dataUpdatedAt} visual={picture.data.visual} />
                    {picture.data.drawn && (
                      <p className="drawn">Drawn by your tutor, so it can contain mistakes. <button type="button" className="link" onClick={() => redraw.mutate(meta.key)}><RotateCw size={15} />Draw a different one</button></p>
                    )}
                    {redraw.error && <Notice>{redraw.error.message}</Notice>}
                  </Suspense>
                )
            ) : (
              <>
                {step === 0 && (
                  <div className="gist">
                    <h1>{meta.title}</h1>
                    <Markdown>{data.gist}</Markdown>
                    {at.deep ? <span className="tag"><Layers size={15} />In depth</span>
                      : (meta.mastery ?? 0) >= 0.7 && <span className="tag"><Sparkles size={15} />You've already shown you know this</span>}
                  </div>
                )}
                <h2>{data.cards[step].heading}</h2>
                <Markdown>{data.cards[step].body}</Markdown>
                {step === 0 && !at.deep && (
                  <button type="button" className="chip see" onClick={see}>
                    {hasPicture(meta) ? <><Play size={18} />{meta.visual ? 'See it happen' : 'See the drawing'}</> : <><PencilRuler size={18} />Draw this for me</>}
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </main>
      <footer className="focus-foot">
        <Button tone="plain" onClick={back} disabled={at.concept === 0 && at.card === 0 && !at.deep}><ArrowLeft size={20} />Back</Button>
        {data && !at.deep && <Button tone="quiet" onClick={() => setAt({ ...at, card: 0, deep: true })}><Layers size={18} />Go deeper</Button>}
        <Button onClick={next} disabled={!data}>{lastStep && at.deep ? 'Back to the lesson' : lastStep && lastConcept ? 'Take the test' : lastStep ? 'Next idea' : 'Next'}<ArrowRight size={20} /></Button>
      </footer>
      {chat && <Chat slug={slug} stopId={stop.id} reading={meta.title} onClose={() => setChat(false)} />}
    </div>
  )
}
