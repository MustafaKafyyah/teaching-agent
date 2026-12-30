import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Check, ExternalLink, FastForward, Flag, Hammer, RotateCcw, RotateCw, X } from 'lucide-react'
import { Link, useLocation } from 'wouter'
import type { Level, RoadmapView, StopView } from '../../shared/types.ts'
import { Roadie } from '../components/Roadie.tsx'
import { Button, Meter, Notice, Problem, Working } from '../components/ui.tsx'
import { api } from '../lib/api.ts'

export const LEVELS: { id: Level; name: string; note: string }[] = [
  { id: 'beginner', name: 'Brand new', note: 'I haven’t programmed before.' },
  { id: 'basics', name: 'Some coding', note: 'I know variables, loops and functions.' },
  { id: 'experienced', name: 'Experienced', note: 'I build software, but want to learn this area.' },
]

export function RoadmapPage({ slug }: { slug: string }) {
  const { data, error, refetch } = useQuery({ queryKey: ['roadmap', slug], queryFn: () => api.roadmap(slug), staleTime: 0 })
  if (error) return <Problem error={error} retry={() => void refetch()} back="/" />
  if (!data) return <Working title="Unfolding the map" lines={['Fetching this roadmap.']} />
  return data.placementDone ? <RoadMap map={data} /> : <Placement map={data} />
}

/** Only on roadmaps that come in two versions. Each keeps its own place on the road. */
function Versions({ map }: { map: RoadmapView }) {
  if (!map.versions) return null
  return (
    <nav className="versions" aria-label="Version of this roadmap">
      {([['Beginner friendly', map.versions.friendly], ['Detailed', map.versions.detailed]] as const).map(([name, slug]) => (
        <Link key={slug} href={`/r/${slug}`} aria-current={slug === map.slug ? 'page' : undefined}>{name}</Link>
      ))}
    </nav>
  )
}

function Placement({ map }: { map: RoadmapView }) {
  const [self, setSelf] = useState<Level | null>(null)
  const [, go] = useLocation()
  const cache = useQueryClient()
  const quiz = useMutation({
    mutationFn: (l: Level) => api.placement(map.slug, l),
    onSuccess: (a) => { cache.setQueryData(['assessment', a.id], a); go(`/quiz/${a.id}`) },
  })
  const skip = useMutation({ mutationFn: (l: Level) => api.setLevel(map.slug, l), onSuccess: (m) => cache.setQueryData(['roadmap', map.slug], m) })
  if (quiz.isPending) return <Working title="Writing your placement quiz" lines={['Picking ideas from along the whole road.', 'Mixing up the question types.', 'Nearly there.']} />
  return (
    <main className="page narrow">
      <div className="lead"><Roadie size={110} /><div><h1>{map.title}</h1><p>{map.stops.length} stops. First, where are you starting from?</p></div></div>
      <Versions map={map} />
      <div className="options" role="radiogroup" aria-label="Your experience">
        {LEVELS.map((l) => (
          <button key={l.id} type="button" role="radio" aria-checked={self === l.id} className={`option ${self === l.id ? 'on' : ''}`} onClick={() => setSelf(l.id)}>
            <span className="option-mark">{self === l.id && <Check size={18} />}</span><span><strong>{l.name}</strong> {l.note}</span>
          </button>
        ))}
      </div>
      <p>A 10-question quiz checks what you already know and finds stops you could skip. "I don't know" is a perfectly good answer.</p>
      {(quiz.error ?? skip.error) && <Notice>{(quiz.error ?? skip.error)!.message}</Notice>}
      <div className="row">
        <Button className="btn-big" disabled={!self || skip.isPending} onClick={() => quiz.mutate(self!)}>Take the quiz</Button>
        <Button tone="plain" className="btn-big" disabled={!self} busy={skip.isPending} onClick={() => skip.mutate(self!)}>Start from the beginning</Button>
      </div>
    </main>
  )
}

const STEP = 124
const TOP = 112
interface Mark { x: number; y: number; stop?: StopView; project?: RoadmapView['projects'][number] }

function layout(map: RoadmapView, width: number): Mark[] {
  const marks: Omit<Mark, 'x' | 'y'>[] = map.stops.flatMap((stop) => {
    const project = map.projects.find((p) => p.afterStopId === stop.id)
    return project ? [{ stop }, { project }] : [{ stop }]
  })
  const swing = Math.min(width * 0.24, 190)
  return marks.map((m, i) => ({ ...m, x: width / 2 + swing * Math.sin(i * 0.95 + 0.6), y: TOP + i * STEP }))
}
const road = (p: { x: number; y: number }[]) =>
  p.map((b, i) => { if (!i) return `M${b.x} ${b.y}`; const a = p[i - 1]; const m = (a.y + b.y) / 2; return `C${a.x} ${m} ${b.x} ${m} ${b.x} ${b.y}` }).join('')

function RoadMap({ map }: { map: RoadmapView }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null)
  const [resetting, setResetting] = useState(false)
  const cache = useQueryClient()
  const level = useMutation({ mutationFn: (l: Level) => api.setLevel(map.slug, l), onSuccess: (m) => cache.setQueryData(['roadmap', map.slug], m) })
  useLayoutEffect(() => {
    const el = box.current!
    const read = () => setWidth(el.clientWidth)
    read()
    const o = new ResizeObserver(read)
    o.observe(el)
    return () => o.disconnect()
  }, [])

  const marks = width ? layout(map, width) : []
  const here = marks.findIndex((m) => m.stop?.id === map.nextStopId)
  const height = TOP + marks.length * STEP + 60
  const done = map.stops.filter((s) => s.status === 'done' || s.status === 'skipped').length
  const last = marks.at(-1)
  const finish = last && { x: width / 2, y: last.y + STEP }

  // Arrive looking at where you are, not at the start.
  const placed = useRef(false)
  useEffect(() => {
    if (placed.current || !marks.length) return
    placed.current = true
    if (here > 1) window.scrollTo({ top: box.current!.offsetTop + marks[here].y - window.innerHeight / 2 })
  })

  const open = map.stops.find((s) => s.id === openId)
  return (
    <main className="map-page">
      <header className="map-head">
        <div>
          <h1>{map.title}</h1>
          <div className="map-progress"><Meter value={done / map.stops.length} label="Stops finished" /><span>{done} of {map.stops.length} stops</span></div>
          <Versions map={map} />
        </div>
        <div className="map-tools">
          <label>Teach me as <select value={map.level ?? 'beginner'} disabled={level.isPending} onChange={(e) => level.mutate(e.target.value as Level)}>{LEVELS.map((l) => <option key={l.id} value={l.id}>{l.name.toLowerCase()}</option>)}</select></label>
          <a href={map.url} target="_blank" rel="noreferrer">Original roadmap<ExternalLink size={15} /></a>
          <Button tone="quiet" aria-haspopup="dialog" onClick={() => setResetting(true)}><RotateCcw size={17} />Reset</Button>
        </div>
      </header>
      {level.error && <Notice>{level.error.message}</Notice>}
      <div className="map" ref={box} style={{ height }}>
        {finish && (
          <svg width={width} height={height} aria-hidden="true">
            {marks.map((m, i) => i % 2 === 0 && <Tree key={i} x={m.x < width / 2 ? Math.min(width - 26, m.x + width * 0.42 + (i % 3) * 14) : Math.max(26, m.x - width * 0.42 - (i % 3) * 14)} y={m.y + 74} big={i % 4 === 0} />)}
            <path d={road([...marks, finish])} className="road-edge" />
            <path d={road([...marks, finish])} className="road" />
            <path d={road([...marks, finish])} className="road-line" />
            {here !== 0 && <path d={road(here < 0 ? [...marks, finish] : marks.slice(0, here + 1))} className="road-line travelled" />}
          </svg>
        )}
        <ol className="stops">
          {marks.map((m, i) => {
            const side = m.x < width / 2 ? 'right' : 'left'
            const label = { [side === 'right' ? 'left' : 'right']: 'calc(100% + 12px)', width: Math.min(250, (side === 'right' ? width - m.x : m.x) - 58) }
            if (m.project) {
              const p = m.project
              return (
                <li key={`p${p.id}`} style={{ left: m.x, top: m.y }}>
                  <Link href={`/r/${map.slug}/p/${p.id}`} className={`roadworks ${p.done ? 'done' : ''}`} aria-label={`Mini project${p.done ? ', finished' : ''}`}>
                    <span>{p.done ? <Check size={24} strokeWidth={3} /> : <Hammer size={24} />}</span>
                    <span className={`stop-label on-${side}`} style={label}><strong>Mini project</strong><small>{p.done ? 'Finished' : p.started ? 'In progress' : 'Build something small'}</small></span>
                  </Link>
                </li>
              )
            }
            const s = m.stop!
            return (
              <li key={s.id} style={{ left: m.x, top: m.y }}>
                <button type="button" className={`stop ${s.status} ${i === here ? 'here' : ''}`} aria-haspopup="dialog" onClick={() => setOpenId(s.id)}>
                  {i === here && <span className="stop-car"><Roadie size={64} /></span>}
                  <span className="stop-dot">
                    {s.status === 'done' ? <Check size={28} strokeWidth={3.5} /> : s.status === 'review' ? <RotateCw size={24} strokeWidth={3} /> : s.status === 'skipped' ? <FastForward size={22} /> : map.stops.indexOf(s) + 1}
                  </span>
                  <span className={`stop-label on-${side}`} style={label}><strong>{s.title}{s.part && ` ${s.part.index}`}</strong><small>{note(s)}</small></span>
                </button>
              </li>
            )
          })}
          {finish && <li style={{ left: finish.x, top: finish.y }}><span className="finish"><Flag size={30} />{done === map.stops.length ? 'You made it' : 'Finish'}</span></li>}
        </ol>
      </div>
      {open && <StopSheet map={map} stop={open} onClose={() => setOpenId(null)} />}
      {resetting && <ResetRoadmap map={map} onClose={() => setResetting(false)} />}
    </main>
  )
}

const note = (s: StopView) =>
  s.status === 'done' ? 'Finished'
    : s.status === 'skipped' ? 'Skipped'
      : s.status === 'review' ? 'Worth a review'
        : s.known ? `You know ${s.known} of ${s.concepts.length}`
          : s.status === 'started' ? 'Started' : `${s.concepts.length} ${s.concepts.length === 1 ? 'idea' : 'ideas'}`

const Tree = ({ x, y, big }: { x: number; y: number; big: boolean }) => (
  <g transform={`translate(${x} ${y}) scale(${big ? 1.25 : 0.9})`}>
    <ellipse cx="0" cy="2" rx="16" ry="4" fill="#14304a" opacity=".12" /><rect x="-3" y="-14" width="6" height="16" rx="2" fill="#9a6a3f" />
    <circle cx="0" cy="-28" r="17" fill="#3fae5c" /><circle cx="-6" cy="-33" r="7" fill="#66c97c" />
  </g>
)

function Sheet({ dialog, title, onClose, children }: { dialog: RefObject<HTMLDialogElement | null>; title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { dialog.current?.showModal() }, [dialog])
  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="sheet-title" onClose={onClose} onClick={(e) => { if (e.target === dialog.current) dialog.current?.close() }}>
      <div className="sheet-in">
        <button type="button" className="icon-btn sheet-x" aria-label="Close" onClick={() => dialog.current?.close()}><X size={22} /></button>
        <h2 id="sheet-title">{title}</h2>
        {children}
      </div>
    </dialog>
  )
}

/** Resets, then drops everything the browser remembered from before. */
function useReset(slug: string, reset: () => Promise<RoadmapView>, onDone: () => void) {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: reset,
    onSuccess: (m) => {
      cache.removeQueries({ predicate: ({ queryKey: [kind, of] }) => !(kind === 'roadmap' && of === slug) })
      onDone()
      cache.setQueryData(['roadmap', slug], m)
    },
  })
}

function ResetRoadmap({ map, onClose }: { map: RoadmapView; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const reset = useReset(map.slug, () => api.resetRoadmap(map.slug), () => { ref.current?.close(); window.scrollTo({ top: 0 }) })
  return (
    <Sheet dialog={ref} title={`Reset all of ${map.title}?`} onClose={onClose}>
      <p>This erases your progress, test results and mini project work on this roadmap. You'll choose your level again. It can't be undone.{map.versions && ` Your stops on the ${map.slug === map.versions.friendly ? 'detailed' : 'beginner friendly'} version stay as they are.`}</p>
      <p className="kept">Lessons already written stay saved, and so do ideas you've been tested on in other roadmaps.</p>
      {reset.error && <Notice>{reset.error.message}</Notice>}
      <Button tone="plain" className="btn-big" disabled={reset.isPending} onClick={() => ref.current?.close()}>Keep my progress</Button>
      <Button tone="stop" className="btn-big" busy={reset.isPending} onClick={() => reset.mutate()}>Reset the whole roadmap</Button>
    </Sheet>
  )
}

function StopSheet({ map, stop, onClose }: { map: RoadmapView; stop: StopView; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const cache = useQueryClient()
  const skip = useMutation({
    mutationFn: (on: boolean) => api.skip(map.slug, [stop.id], on),
    onSuccess: (m) => { cache.setQueryData(['roadmap', map.slug], m); onClose() },
  })
  const [resetting, setResetting] = useState(false)
  const reset = useReset(map.slug, () => api.resetStop(map.slug, stop.id), () => ref.current?.close())
  const name = `${stop.title}${stop.part ? ` (part ${stop.part.index} of ${stop.part.of})` : ''}`
  if (resetting) {
    return (
      <Sheet key="reset" dialog={ref} title={`Reset ${name}?`} onClose={onClose}>
        <p>This erases your progress and test results for this stop, so it's like new. It can't be undone.</p>
        <p className="kept">The lesson stays saved, and so do ideas you've been tested on at other stops. Mini projects aren't touched.</p>
        {reset.error && <Notice>{reset.error.message}</Notice>}
        <Button tone="plain" className="btn-big" disabled={reset.isPending} onClick={() => setResetting(false)}>Keep my progress</Button>
        <Button tone="stop" className="btn-big" busy={reset.isPending} onClick={() => reset.mutate()}>Reset this stop</Button>
      </Sheet>
    )
  }
  const at = `/r/${map.slug}`
  const id = encodeURIComponent(stop.id)
  return (
    <Sheet key="stop" dialog={ref} title={name} onClose={onClose}>
        {stop.topic !== stop.title && <p>Part of {stop.topic}</p>}
        <ul className="ideas">{stop.concepts.map((c) => <li key={c.key}>{c.title}</li>)}</ul>
        {stop.reviewId && <Link className="btn btn-warn btn-big" href={`/quiz/${stop.reviewId}/review`}><RotateCw size={20} />Review what you missed</Link>}
        <Link className={`btn btn-big ${stop.reviewId ? 'btn-plain' : 'btn-go'}`} href={`${at}/s/${id}`}>{stop.status === 'done' ? 'Read it again' : stop.status === 'new' || stop.status === 'skipped' ? 'Start the lesson' : 'Open the lesson'}<ArrowRight size={20} /></Link>
        <Link className="btn btn-plain btn-big" href={`${at}/t/${id}`}>{stop.status === 'new' ? 'I know this, test me' : 'Take the test'}</Link>
        {stop.status !== 'done' && <Button tone="quiet" busy={skip.isPending} onClick={() => skip.mutate(stop.status !== 'skipped')}>{stop.status === 'skipped' ? 'Put it back on my road' : 'Skip this stop'}</Button>}
        {(stop.status === 'started' || stop.status === 'review' || stop.status === 'done') && <Button tone="quiet" disabled={skip.isPending} onClick={() => setResetting(true)}><RotateCcw size={18} />Reset this stop</Button>}
        {skip.error && <Notice>{skip.error.message}</Notice>}
    </Sheet>
  )
}
