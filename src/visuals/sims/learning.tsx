import { useMemo, useState } from 'react'
import { Pause, Play, RotateCcw, StepForward } from 'lucide-react'
import { Button } from '../../components/ui.tsx'
import { Choice, Say, Slider, useTicker, useWidth } from '../parts.tsx'

const line = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')

// ---------------------------------------------------------------- descent

const START = -2.6
export function Descent() {
  const [ref, width] = useWidth()
  const [rate, setRate] = useState(0.1)
  const [path, setPath] = useState([START])
  const [on, setOn] = useState(false)
  const H = 260, base = H - 34
  const w = path.at(-1)!
  const loss = (v: number) => v * v
  const X = (v: number) => ((v + 3.4) / 6.8) * width
  const Y = (v: number) => base - (loss(v) / 11.6) * (base - 14)
  const lost = Math.abs(w) > 3.3
  const there = Math.abs(w) < 0.02
  const move = () => { if (lost || there) { setOn(false); return } setPath([...path, w - rate * 2 * w]) }
  useTicker(on, 420, move)
  const reset = (r = rate) => { setRate(r); setPath([START]); setOn(false) }
  const curve = Array.from({ length: 81 }, (_, i): [number, number] => { const v = -3.4 + (i / 80) * 6.8; return [X(v), Y(v)] })
  const seen = path.filter((v) => Math.abs(v) <= 3.3)
  const ball = seen.at(-1)!
  return (
    <>
      <div ref={ref} className="plot"><svg width={width} height={H} role="img" aria-label={`Loss ${loss(w).toFixed(2)} after ${path.length - 1} steps`}>
        <line className="axis" x1={0} x2={width} y1={base} y2={base} />
        <path className="curve" d={line(curve)} />
        {seen.length > 1 && <path className="trail" d={line(seen.map((v) => [X(v), Y(v)]))} />}
        {seen.slice(0, -1).map((v, i) => <circle key={i} className="was" cx={X(v)} cy={Y(v)} r={4} />)}
        <circle className="ball" r={10} style={{ transform: `translate(${X(ball)}px, ${Y(ball) - 9}px)` }} />
        <text x={X(0)} y={H - 10} textAnchor="middle">best weight</text>
        <text x={4} y={16}>high loss</text>
      </svg></div>
      <Slider label="Learning rate" value={rate} min={0.02} max={1.1} step={0.02} show={rate.toFixed(2)} onChange={reset} />
      <div className="row">
        <Button onClick={() => setOn(!on)} disabled={lost || there}>{on ? <Pause size={18} /> : <Play size={18} />}{on ? 'Pause' : 'Train'}</Button>
        <Button tone="plain" onClick={move} disabled={on || lost || there}><StepForward size={18} />One step</Button>
        <Button tone="quiet" onClick={() => reset()}><RotateCcw size={18} />Start over</Button>
      </div>
      <Say title={lost ? 'It flew out of the valley' : there ? `At the bottom after ${path.length - 1} steps` : `Step ${path.length - 1}, loss ${loss(w).toFixed(2)}`}>
        {lost ? 'The learning rate is so big that each step lands higher up the other side. In real training you\'d see the loss shoot up. Turn the rate down.'
          : there ? rate > 0.5 ? 'It got there by jumping from side to side. Try something near 0.4.' : 'The slope is almost flat here, so the steps have shrunk to nothing.'
          : path.length === 1 ? 'The ball is a model with one weight, and its height is how wrong it is. Try a tiny learning rate, then one above 1.'
          : 'The slope says which way is down and how steep it is. Step size is slope times learning rate, so steps shrink as it flattens out.'}
      </Say>
      <p className="fine">Real models have millions of weights and a much bumpier landscape, but every step works like this one.</p>
    </>
  )
}

// --------------------------------------------------------------- averages

const BINS = 32, TOP = 4 // waiting times, average 1, most of them short
export function Averages() {
  const [ref, width] = useWidth()
  const [n, setN] = useState(1)
  const [means, setMeans] = useState<number[]>([])
  const H = 240, base = H - 30
  const take = (k: number, size = n, old = means) => setMeans([...old, ...Array.from({ length: k }, () => { let s = 0; for (let i = 0; i < size; i++) s -= Math.log(1 - Math.random()); return s / size })])
  const counts = Array.from({ length: BINS }, () => 0)
  for (const m of means) if (m < TOP) counts[Math.floor((m / TOP) * BINS)]++
  const sd = 1 / Math.sqrt(n)
  const bell = (x: number) => (means.length * (TOP / BINS) * Math.exp(-((x - 1) ** 2) / (2 * sd * sd))) / (sd * Math.sqrt(2 * Math.PI))
  const top = Math.max(8, ...counts, bell(1)) * 1.05
  const slot = width / BINS
  const Y = (c: number) => base - (c / top) * (base - 10)
  const curve = Array.from({ length: 121 }, (_, i): [number, number] => [(i / 120) * width, Y(bell((i / 120) * TOP))])
  return (
    <>
      <p className="key"><span><i className="busy" />Averages collected</span><span><i className="curve-key" />Predicted bell curve</span></p>
      <div ref={ref} className="plot"><svg width={width} height={H} role="img" aria-label={`${means.length} averages of ${n} values each`}>
        {counts.map((c, i) => c > 0 && <rect key={i} className="col" x={i * slot + 1} width={Math.max(1, slot - 2)} y={Y(c)} height={base - Y(c)} rx={Math.min(3, slot / 4)}><title>{`${c} averages between ${((i * TOP) / BINS).toFixed(2)} and ${(((i + 1) * TOP) / BINS).toFixed(2)} minutes`}</title></rect>)}
        {means.length > 0 && <path className="model" d={line(curve)} />}
        <line className="axis" x1={0} x2={width} y1={base} y2={base} />
        {[0, 1, 2, 3].map((v) => <text key={v} x={(v / TOP) * width + (v ? 0 : 2)} y={H - 10} textAnchor={v ? 'middle' : 'start'}>{v} min</text>)}
      </svg></div>
      <Choice label="Values in each average" value={String(n)} onChange={(v) => { setN(Number(v)); take(300, Number(v), []) }} options={[['1', 'Single values'], ['2', 'Averages of 2'], ['5', 'of 5'], ['30', 'of 30']]} />
      <div className="row"><Button onClick={() => take(300)} disabled={means.length >= 3000}>Collect 300</Button><Button tone="plain" onClick={() => take(1)} disabled={means.length >= 3000}>Just one</Button></div>
      <Say title={!means.length ? 'Waiting for a bus' : n === 1 ? 'Nothing like a bell curve' : n < 30 ? 'Getting rounder' : 'There\'s the bell'}>
        {!means.length ? 'Most waits are short and a few are very long. Collect some single waits first, then look at averages.'
          : n === 1 ? 'Raw waiting times are lopsided, and more data won\'t change that. Now switch to averages.'
          : n < 30 ? 'Very long and very short waits start to cancel out, although a lean to the left remains.'
          : `Averages of 30 pile up evenly around 1 minute, even though the waits themselves are lopsided. Their spread is about ${sd.toFixed(2)}: the original spread divided by the square root of 30.`}
      </Say>
    </>
  )
}

// -------------------------------------------------------------- threshold

/** Model scores for 40 emails. Fixed, so the numbers can be talked about. */
const SPAM = [0.97, 0.95, 0.93, 0.92, 0.88, 0.86, 0.84, 0.79, 0.76, 0.71, 0.66, 0.61, 0.52, 0.44, 0.31]
const FINE = [0.83, 0.73, 0.64, 0.57, 0.53, 0.47, 0.42, 0.38, 0.35, 0.29, 0.27, 0.24, 0.21, 0.19, 0.17, 0.14, 0.12, 0.11, 0.09, 0.07, 0.06, 0.05, 0.04, 0.03, 0.02]
export function Threshold() {
  const [cut, setCut] = useState(0.5)
  const caught = SPAM.filter((s) => s >= cut).length
  const wronged = FINE.filter((s) => s >= cut).length
  const precision = caught + wronged ? caught / (caught + wronged) : null
  const recall = caught / SPAM.length
  const f1 = precision !== null && precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0
  const pct = (v: number | null) => (v === null ? 'none' : `${Math.round(v * 100)}%`)
  const strip = (name: string, scores: number[], kind: string) => (
    <div className={`strip ${kind}`}><strong>{name}</strong><div>{scores.map((s) => <i key={s} title={`Score ${s.toFixed(2)}`} className={s >= cut ? 'flagged' : ''} style={{ left: `${s * 100}%` }} />)}<b style={{ left: `${cut * 100}%` }} /></div></div>
  )
  return (
    <>
      <div className="strips">{strip('Real spam', SPAM, 'is-spam')}{strip('Normal email', FINE, 'is-fine')}
        <p><span>0, looks fine</span><span>score</span><span>1, looks like spam</span></p></div>
      <Slider label="Block anything scoring at least" value={cut} min={0.01} max={1} step={0.01} show={cut.toFixed(2)} onChange={setCut} />
      <table className="matrix">
        <thead><tr><td /><th scope="col">Blocked</th><th scope="col">Let through</th></tr></thead>
        <tbody>
          <tr><th scope="row">Real spam</th><td className="good"><strong>{caught}</strong>caught</td><td className="bad"><strong>{SPAM.length - caught}</strong>missed</td></tr>
          <tr><th scope="row">Normal email</th><td className="bad"><strong>{wronged}</strong>wrongly blocked</td><td className="good"><strong>{FINE.length - wronged}</strong>delivered</td></tr>
        </tbody>
      </table>
      <ol className="bars three">
        {([['Precision', precision, 'of blocked mail was spam'], ['Recall', recall, 'of spam was blocked'], ['F1', f1, 'balances the two']] as const).map(([k, v, what]) => (
          <li key={k}><strong>{k}</strong><span className="fall"><i style={{ width: `${(v ?? 0) * 100}%` }} /></span><output>{pct(v)}</output><small>{what}</small></li>
        ))}
      </ol>
      <Say title={cut >= 0.85 ? 'Careful: real mail is safe, spam gets in' : cut <= 0.3 ? 'Strict: little spam, but you lose real mail' : 'Somewhere in between'}>
        {cut >= 0.85 ? 'High precision, low recall. When it blocks something it\'s right, but it misses a lot.'
          : cut <= 0.3 ? 'High recall, low precision. For a spam filter that\'s bad news. For a first medical screening it could be just right.'
          : 'The model hasn\'t changed, only the line you drew. Which mistake hurts more is your decision, not the model\'s.'}
      </Say>
    </>
  )
}

// --------------------------------------------------------------- clusters

type P = [number, number]
const HOMES: P[] = [[0.24, 0.3], [0.74, 0.26], [0.52, 0.76]]
const scatter = (): P[] => HOMES.flatMap(([x, y]) => Array.from({ length: 14 }, (): P => {
  const r = Math.sqrt(Math.random()) * 0.17, a = Math.random() * 2 * Math.PI
  return [x + r * Math.cos(a), y + r * Math.sin(a)]
}))
export function Clusters() {
  const [ref, width] = useWidth()
  const [points, setPoints] = useState(scatter)
  const [k, setK] = useState(3)
  const begin = (ps: P[], n: number) => ps.slice(0, n) // deliberately poor: all in one corner
  const [centres, setCentres] = useState(() => begin(points, 3))
  const [phase, setPhase] = useState<'start' | 'joined' | 'moved' | 'settled'>('start')
  const [on, setOn] = useState(false)
  const H = 300
  const owner = useMemo(() => points.map((p) => centres.reduce((best, c, i) => (Math.hypot(p[0] - c[0], p[1] - c[1]) < Math.hypot(p[0] - centres[best][0], p[1] - centres[best][1]) ? i : best), 0)), [points, centres])
  // Between moving the centres and joining again, points still wear their old colour.
  const [worn, setWorn] = useState<number[] | null>(null)
  const step = () => {
    if (phase === 'settled') { setOn(false); return }
    if (phase !== 'joined') {
      if (phase === 'moved' && worn && worn.every((v, i) => v === owner[i])) { setPhase('settled'); setOn(false); return }
      setWorn(owner)
      setPhase('joined')
    } else {
      setCentres(centres.map((c, i): P => {
        const mine = points.filter((_, j) => worn![j] === i)
        return mine.length ? [mine.reduce((s, p) => s + p[0], 0) / mine.length, mine.reduce((s, p) => s + p[1], 0) / mine.length] : c
      }))
      setPhase('moved')
    }
  }
  useTicker(on, 850, step)
  const reset = (n = k, ps = points) => { setK(n); setPoints(ps); setCentres(begin(ps, n)); setWorn(null); setPhase('start'); setOn(false) }
  return (
    <>
      <div ref={ref} className="plot cloud"><svg width={width} height={H} role="img" aria-label={`${points.length} points and ${k} centres`}>
        {points.map(([x, y], i) => <circle key={i} className={worn ? `c${worn[i]}` : ''} cx={x * width} cy={y * H} r={6} />)}
        {centres.map(([x, y], i) => <g key={i} className={`centre c${i}`} style={{ transform: `translate(${x * width}px, ${y * H}px)` }}><rect x={-12} y={-12} width={24} height={24} rx={7} /><text textAnchor="middle" y={5}>{i + 1}</text></g>)}
      </svg></div>
      <Choice label="Number of groups" value={String(k)} onChange={(v) => reset(Number(v))} options={[['2', '2 groups'], ['3', '3 groups']]} />
      <div className="row">
        <Button onClick={() => setOn(!on)} disabled={phase === 'settled'}>{on ? <Pause size={18} /> : <Play size={18} />}{on ? 'Pause' : 'Find groups'}</Button>
        <Button tone="plain" onClick={step} disabled={on || phase === 'settled'}><StepForward size={18} />One step</Button>
        <Button tone="quiet" onClick={() => reset(k, scatter())}><RotateCcw size={18} />New points</Button>
      </div>
      <Say title={{ start: 'Drop the centres anywhere', joined: 'Each point joins its nearest centre', moved: 'Each centre moves to the middle of its group', settled: 'Nothing changes any more: done' }[phase]}>
        {phase === 'start' ? 'Nobody has told the computer which points belong together. The numbered squares are first guesses, and poor ones.'
          : phase === 'joined' ? 'Colour shows the group. Next, the centres will move.'
          : phase === 'moved' ? 'Now some points are closer to a different centre, so they get to choose again.'
          : k === 2 ? 'It found two groups because you asked for two, although your eyes see three. K-means never tells you that the number was wrong.'
          : 'Usually it finds the three clumps. If two centres ended up sharing one, that\'s a real weakness: the result depends on where they start, so people run it several times.'}
      </Say>
    </>
  )
}
