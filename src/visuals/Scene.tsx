import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Eye, Lock, LockOpen, Pause, Play, RotateCcw } from 'lucide-react'
import { layout, linksOf, type Scene, type Step } from '../../shared/visual.ts'
import { calm, PartIcon, useTicker, useWidth } from './parts.tsx'

/** Long enough to read the note before moving on. */
const reading = (s: Step) => 1800 + (s.note.length + (s.wire?.length ?? 0) / 2) * 42

/** What an eavesdropper gets instead: the right amount of nothing. The same every time, so it doesn't flicker. */
function scramble(text: string) {
  let n = 7
  const hex = () => { n = (n * 1103515245 + 12345) % 2147483648; return ((n >> 8) & 255).toString(16).padStart(2, '0') }
  return Array.from({ length: Math.min(64, Math.max(16, Math.ceil(text.length / 2))) }, (_, i) => hex() + (i % 16 === 15 ? '\n' : ' ')).join('').trim()
}

/** Plays a scene one step at a time. `snoop` shows messages the way someone listening on the network would see them. */
export function SceneView({ scene, snoop = false, onStep, children }: { scene: Scene; snoop?: boolean; onStep?: (i: number) => void; children?: ReactNode }) {
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(false)
  const last = scene.steps.length - 1
  const step = scene.steps[Math.min(at, last)]
  const go = (i: number) => { const to = Math.min(last, Math.max(0, i)); setAt(to); onStep?.(to) }
  useTicker(playing, reading(step), () => { if (at >= last - 1) setPlaying(false); go(at + 1) })

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    // The page uses the same keys to change cards; while the picture has focus they belong to it.
    e.stopPropagation()
    e.preventDefault()
    setPlaying(false)
    go(at + (e.key === 'ArrowRight' ? 1 : -1))
  }
  const pick = (i: number) => { setPlaying(false); go(i) }
  const hidden = snoop && step.sealed
  return (
    <div className="scene" onKeyDown={onKeyDown}>
      <div className="stage">
        {scene.kind === 'sequence' ? <Sequence scene={scene} at={at} onPick={pick} />
          : scene.kind === 'graph' ? <Graph scene={scene} at={at} />
          : scene.kind === 'stack' ? <Stack scene={scene} step={step} />
          : <Table step={step} at={at} />}
      </div>
      <div className="player">
        <button type="button" className="player-go" aria-label={playing ? 'Pause' : at === last ? 'Play again' : 'Play'}
          onClick={() => { if (!playing && at === last) go(0); setPlaying(!playing) }}>
          {playing ? <Pause size={22} /> : at === last ? <RotateCcw size={22} /> : <Play size={22} />}
        </button>
        <ol className="ticks" aria-hidden="true">{scene.steps.map((_, i) => <li key={i} className={i === at ? 'now' : i < at ? 'past' : ''}><button type="button" tabIndex={-1} onClick={() => pick(i)} /></li>)}</ol>
        <button type="button" className="player-step" aria-label="Previous step" disabled={at === 0} onClick={() => pick(at - 1)}><ArrowLeft size={20} /></button>
        <button type="button" className="player-step" aria-label="Next step" disabled={at === last} onClick={() => pick(at + 1)}><ArrowRight size={20} /></button>
      </div>
      <div className="say" aria-live={playing ? 'off' : 'polite'}>
        <h3><span className="say-no">{at + 1}</span>{step.title}</h3>
        <p>{step.note}</p>
        {step.wire && (
          <figure className={`wire ${hidden ? 'wire-hidden' : ''}`}>
            {step.sealed !== undefined && (
              <figcaption>
                {hidden ? <><Eye size={16} />What someone on the network sees</> : step.sealed ? <><Lock size={16} />Encrypted on the way</> : <><LockOpen size={16} />Readable by anyone on the way</>}
              </figcaption>
            )}
            <pre>{hidden ? scramble(step.wire) : step.wire}</pre>
          </figure>
        )}
      </div>
      {children}
    </div>
  )
}

function Sequence({ scene, at, onPick }: { scene: Scene; at: number; onPick: (i: number) => void }) {
  const n = scene.parts.length
  const lane = (id: string) => ((scene.parts.findIndex((p) => p.id === id) + 0.5) / n) * 100
  const { from, to } = scene.steps[at].moves![0]
  const box = useRef<HTMLDivElement>(null)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const el = box.current!
    const row = el.querySelector<HTMLElement>('.msg.now')!
    // The newest message sits at the bottom, like in a chat.
    el.scrollTo({ top: at === 0 ? 0 : row.offsetTop + row.offsetHeight + 14 - el.clientHeight, behavior: calm() ? 'auto' : 'smooth' })
  }, [at])
  return (
    <div className="seq" style={{ '--lanes': n } as CSSProperties}>
      <div className="lanes-head">
        {scene.parts.map((p) => <div key={p.id} className={`who ${p.id === from || p.id === to ? 'on' : ''}`}><PartIcon name={p.icon} />{p.label}</div>)}
      </div>
      <div ref={box} className={`lanes-scroll ${scrolled ? 'more' : ''}`} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)}><div className="lanes">
        {scene.parts.map((p) => <i key={p.id} className="life" style={{ left: `${lane(p.id)}%` }} />)}
        <ol>
          {scene.steps.map((s, i) => {
            const m = s.moves![0]
            const a = lane(m.from), b = lane(m.to)
            const self = m.from === m.to
            const state = i === at ? 'now' : i < at ? 'past' : 'next'
            const style = self ? { '--a': `${a}%` } : { '--a': `${Math.min(a, b)}%`, '--w': `${Math.abs(a - b)}%` }
            return (
              <li key={i} className={`msg ${state} ${self ? 'self' : a < b ? 'right-way' : 'left-way'}`} style={style as CSSProperties}>
                <button type="button" tabIndex={-1} aria-hidden={state === 'next'} aria-current={state === 'now' ? 'step' : undefined} onClick={() => onPick(i)}>
                  <span className="msg-text">{s.sealed && <Lock size={13} aria-label="Encrypted" />}{s.title}</span>
                  {!self && <span className="msg-line">{state === 'now' && <span className="packet" key={at}>{s.sealed ? <Lock size={13} /> : <i />}</span>}</span>}
                </button>
              </li>
            )
          })}
        </ol>
      </div></div>
    </div>
  )
}

function Graph({ scene, at }: { scene: Scene; at: number }) {
  const [ref, width] = useWidth()
  const links = useMemo(() => linksOf(scene), [scene])
  const plan = useMemo(() => (width ? layout(scene.parts, links, width) : null), [scene, links, width])
  const step = scene.steps[at]
  const moves = step.moves ?? []
  const lit = new Set([...(step.focus ?? []), ...moves.map((m) => m.to)])
  const from = new Set(moves.map((m) => m.from))
  const used = new Set(scene.steps.slice(0, at + 1).flatMap((s) => (s.moves ?? []).map((m) => `${m.from}>${m.to}`)))
  return (
    <div ref={ref} className="graph" style={{ height: plan?.height ?? 260 }}>
      {plan && (
        <>
          <svg width={plan.width} height={plan.height} aria-hidden="true">
            <defs>
              {['', '-on'].map((k) => <marker key={k} id={`tip${k}`} className={`tip${k}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto"><path d="M1 1 9 5 1 9z" /></marker>)}
            </defs>
            {plan.edges.map((e) => {
              const on = moves.some((m) => (m.from === e.from && m.to === e.to) || (m.from === e.to && m.to === e.from && !links.some((l) => l.from === m.from && l.to === m.to)))
              const seen = used.has(`${e.from}>${e.to}`) || used.has(`${e.to}>${e.from}`)
              return <path key={`${e.from}>${e.to}`} d={e.path} className={on ? 'on' : seen ? 'seen' : ''} markerEnd={`url(#tip${on ? '-on' : ''})`} />
            })}
          </svg>
          {plan.boxes.map((b, i) => (
            <div key={b.id} className={`node ${lit.has(b.id) ? 'on' : from.has(b.id) ? 'from' : ''}`} style={{ left: b.x - b.w / 2, top: b.y - b.h / 2, width: b.w, height: b.h }}>
              <PartIcon name={scene.parts[i].icon} />{scene.parts[i].label}
            </div>
          ))}
          {moves.map((m) => {
            const straight = plan.edges.find((e) => e.from === m.from && e.to === m.to)
            const edge = straight ?? plan.edges.find((e) => e.from === m.to && e.to === m.from)
            return edge && <span key={`${at}/${m.from}>${m.to}`} className={`token ${straight ? '' : 'token-back'}`} style={{ offsetPath: `path("${edge.path}")` }} />
          })}
        </>
      )}
    </div>
  )
}

const Stack = ({ scene, step }: { scene: Scene; step: Step }) => (
  <ol className="slabs">
    {scene.parts.map((p) => (
      <li key={p.id} className={step.focus?.includes(p.id) ? 'on' : ''}>
        <PartIcon name={p.icon} /><strong>{p.label}</strong>{p.detail && <span>{p.detail}</span>}
      </li>
    ))}
  </ol>
)

function Table({ step, at }: { step: Step; at: number }) {
  // Remember the tallest version so the controls below don't jump about.
  const [ref, width] = useWidth()
  const [tallest, setTallest] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const height = ref.current!.firstElementChild!.getBoundingClientRect().height
    setTallest((t) => (t.width !== width ? { width, height } : height > t.height ? { width, height } : t))
  }, [at, width, ref])
  return (
    <div ref={ref} className="frames" style={{ minHeight: tallest.height }}>
      <table>
        <thead><tr>{step.columns!.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
        <tbody>
          {step.rows!.map((r, i) => <tr key={`${step.mark?.includes(i) ? at : ''}/${i}`} className={step.mark?.includes(i) ? 'on' : ''}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}
          {!step.rows!.length && <tr><td colSpan={step.columns!.length} className="none">Nothing here yet</td></tr>}
        </tbody>
      </table>
    </div>
  )
}
