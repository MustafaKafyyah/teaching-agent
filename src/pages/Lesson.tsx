import { useEffect, useState } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, Layers, MessageCircle, Sparkles, X } from 'lucide-react'
import { Link, useLocation } from 'wouter'
import type { ConceptLesson, Lesson } from '../../shared/types.ts'
import { Chat } from '../components/Chat.tsx'
import { QuickCheck } from '../components/QuickCheck.tsx'
import { Button, Markdown, Meter, Problem, useFocusOn, Working } from '../components/ui.tsx'
import { api } from '../lib/api.ts'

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
  // `card` counts through a concept's cards; one past the end is its quick check.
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
  const steps = data ? data.cards.length + (data.check ? 1 : 0) : 0
  const lastConcept = at.concept === lesson.concepts.length - 1
  const lastStep = !!data && at.card >= steps - 1
  const onCheck = !!data && at.card >= data.cards.length
  const focus = useFocusOn<HTMLDivElement>(`${at.concept}/${at.card}/${at.deep}`)

  const testPath = `/r/${slug}/t/${encodeURIComponent(stop.id)}`
  const next = () => {
    if (!lastStep) setAt({ ...at, card: at.card + 1 })
    else if (at.deep) setAt({ concept: at.concept, card: Math.max(0, (parts[at.concept].data?.cards.length ?? 1) - 1), deep: false })
    else if (lastConcept) go(testPath)
    else setAt({ concept: at.concept + 1, card: 0, deep: false })
  }
  const back = () => {
    if (at.card > 0) setAt({ ...at, card: at.card - 1 })
    else if (at.deep) setAt({ ...at, deep: false })
    else if (at.concept > 0) {
      const prev = parts[at.concept - 1].data
      setAt({ concept: at.concept - 1, card: prev ? prev.cards.length + (prev.check ? 1 : 0) - 1 : 0, deep: false })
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

  const fraction = (at.concept + (steps ? Math.min(at.card, steps) / steps : 0)) / lesson.concepts.length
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
            {onCheck ? <QuickCheck check={data.check!} /> : (
              <>
                {at.card === 0 && (
                  <div className="gist">
                    <h1>{meta.title}</h1>
                    <Markdown>{data.gist}</Markdown>
                    {at.deep ? <span className="tag"><Layers size={15} />In depth</span>
                      : (meta.mastery ?? 0) >= 0.7 && <span className="tag"><Sparkles size={15} />You've already shown you know this</span>}
                  </div>
                )}
                <h2>{data.cards[at.card].heading}</h2>
                <Markdown>{data.cards[at.card].body}</Markdown>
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
