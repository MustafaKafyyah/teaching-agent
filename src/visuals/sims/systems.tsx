import { useMemo, useRef, useState } from 'react'
import { Pause, Play, Power, RotateCcw, Send } from 'lucide-react'
import { Button } from '../../components/ui.tsx'
import { Choice, Say, Slider, useTicker } from '../parts.tsx'

const SIZE = 5
export function RateLimit() {
  const [tokens, setTokens] = useState(SIZE)
  const [refill, setRefill] = useState(1)
  const [log, setLog] = useState<{ id: number; ok: boolean }[]>([])
  const count = useRef(0)
  useTicker(tokens < SIZE, 100, () => setTokens((t) => Math.min(SIZE, t + refill / 10)))
  const send = (n: number) => {
    const pass = Math.min(n, Math.floor(tokens + 1e-9))
    setTokens(tokens - pass)
    setLog([...log, ...Array.from({ length: n }, (_, i) => ({ id: count.current++, ok: i < pass }))].slice(-24))
  }
  const refused = log.slice(-1)[0]?.ok === false
  return (
    <>
      <div className="bucket" role="img" aria-label={`${Math.floor(tokens)} of ${SIZE} tokens left`}>
        {Array.from({ length: SIZE }, (_, i) => <span key={i}><i style={{ transform: `scaleY(${Math.min(1, Math.max(0, tokens - i))})` }} /></span>)}
      </div>
      <div className="row"><Button onClick={() => send(1)}><Send size={18} />Send 1</Button><Button tone="plain" onClick={() => send(8)}>Send 8 at once</Button></div>
      <Slider label="Tokens added each second" value={refill} min={0.5} max={4} step={0.5} show={refill.toFixed(1)} onChange={setRefill} />
      <ol className="answers" aria-label="Answers, oldest first">{log.map((r) => <li key={r.id} className={r.ok ? 'ok' : 'no'}>{r.ok ? '200' : '429'}</li>)}</ol>
      <Say title={!log.length ? 'Each request costs one token' : refused ? '429 Too Many Requests' : '200 OK'}>
        {!log.length ? 'The bucket holds five and refills by itself. Send one request, then try eight at once.'
          : refused ? 'The bucket ran dry, so the rest were turned away without doing any work. A good client reads the Retry-After header and waits, rather than hammering away.'
          : 'There was a token to spend. Short bursts are fine as long as you slow down afterwards; that\'s what makes a token bucket friendlier than a strict "one per second".'}
      </Say>
    </>
  )
}

type Policy = 'turns' | 'least'
interface Server { jobs: { id: number; left: number }[]; up: boolean; done: number }
const fresh = (): Server[] => ['A', 'B', 'C'].map(() => ({ jobs: [], up: true, done: 0 }))

export function Balancer() {
  const [servers, setServers] = useState(fresh)
  const [policy, setPolicy] = useState<Policy>('turns')
  const [running, setRunning] = useState(false)
  const [lost, setLost] = useState(0)
  const n = useRef(0)
  const turn = useRef(0)
  useTicker(running, 450, () => {
    const next = servers.map((s) => {
      const jobs = s.jobs.map((j, i) => (i < 2 ? { ...j, left: j.left - 1 } : j)) // each server works on two at a time
      return { ...s, jobs: jobs.filter((j) => j.left > 0), done: s.done + jobs.filter((j) => j.left <= 0).length }
    })
    const up = next.flatMap((s, i) => (s.up ? [i] : []))
    for (let i = 0; i < 2; i++) {
      const id = n.current++
      if (!up.length) { setLost((l) => l + 1); continue }
      const to = policy === 'turns' ? up[turn.current++ % up.length] : up.reduce((a, b) => (next[b].jobs.length < next[a].jobs.length ? b : a))
      // Every third request is a slow one: enough to make taking turns unfair.
      next[to].jobs = [...next[to].jobs, { id, left: id % 3 === 0 ? 6 : 1 }].slice(0, 12)
    }
    setServers(next)
  })
  const toggle = (i: number) => {
    setLost((l) => l + (servers[i].up ? servers[i].jobs.length : 0))
    setServers(servers.map((s, j) => (i === j ? { ...s, up: !s.up, jobs: [] } : s)))
  }
  const reset = () => { setServers(fresh()); setLost(0); setRunning(false); n.current = 0; turn.current = 0 }
  const down = servers.filter((s) => !s.up).length
  const queue = servers.map((s) => s.jobs.length)
  return (
    <>
      <Choice label="How to choose a server" value={policy} onChange={setPolicy} options={[['turns', 'Take turns'], ['least', 'Least busy']]} />
      <ol className="farm">
        {servers.map((s, i) => (
          <li key={i} className={s.up ? '' : 'down'}>
            <strong>Server {'ABC'[i]}</strong>
            <span className="jobs" role="img" aria-label={s.up ? `${s.jobs.length} requests waiting or running` : 'Switched off'}>{s.up ? s.jobs.map((j, k) => <i key={j.id} className={`${j.left > 1 ? 'slow' : ''} ${k < 2 ? 'busy' : ''}`} />) : 'off'}</span>
            <output>{s.done} done</output>
            <button type="button" className="icon-btn" aria-pressed={!s.up} aria-label={`Switch server ${'ABC'[i]} ${s.up ? 'off' : 'on'}`} title={s.up ? 'Switch off' : 'Switch on'} onClick={() => toggle(i)}><Power size={18} /></button>
          </li>
        ))}
      </ol>
      <p className="key"><span><i className="busy" />Working</span><span><i />Waiting</span><span><i className="slow" />Slow request</span></p>
      <div className="row"><Button onClick={() => setRunning(!running)}>{running ? <Pause size={18} /> : <Play size={18} />}{running ? 'Pause' : 'Send traffic'}</Button><Button tone="plain" onClick={reset}><RotateCcw size={18} />Start over</Button></div>
      <Say title={down === 3 ? 'Nobody left to answer' : down ? `Server ${servers.flatMap((s, i) => (s.up ? [] : ['ABC'[i]])).join(' and ')} is off` : Math.max(...queue) - Math.min(...queue) >= 4 ? 'One server is falling behind' : 'Traffic is shared'}>
        {down === 3 ? `Every request now fails: ${lost} lost so far. Even the balancer itself needs a spare.`
          : down ? `${lost ? `${lost} requests on it were lost. ` : ''}Health checks notice and send new traffic to the others. They now have more to do, so plan for one fewer server than you own.`
          : policy === 'turns' ? 'Each server gets the next request in line, however busy it is. That works when requests cost about the same. Here every third one is slow, so watch who gets stuck with them.'
          : 'Each request goes to whichever server has the least on its plate, so slow requests don\'t pile up in one place. Switch a server off and see what happens.'}
      </Say>
    </>
  )
}

const ROWS = 60
export function IndexSearch() {
  // A fixed shuffle: rows sit on disk in the order they arrived.
  const heap = useMemo(() => { const a = Array.from({ length: ROWS }, (_, i) => i + 1); let r = 11; for (let i = ROWS - 1; i > 0; i--) { r = (r * 75 + 74) % 65537; const j = r % (i + 1); [a[i], a[j]] = [a[j], a[i]] } return a }, [])
  const [want, setWant] = useState(42)
  const [step, setStep] = useState(0)
  const [on, setOn] = useState(false)
  const [size, setSize] = useState(6)
  const scan = heap.indexOf(want) + 1
  const probes = useMemo(() => {
    const seen: { lo: number; hi: number; mid: number }[] = []
    for (let lo = 1, hi = ROWS; lo <= hi;) { const mid = (lo + hi) >> 1; seen.push({ lo, hi, mid }); if (mid === want) break; if (mid < want) lo = mid + 1; else hi = mid - 1 }
    return seen
  }, [want])
  useTicker(on, 110, () => { if (step + 1 >= Math.max(scan, probes.length * 3)) setOn(false); setStep(step + 1) })
  const seen = Math.min(step, scan)
  const probed = Math.min(probes.length, Math.ceil(step / 3))
  const range = probed ? probes[probed - 1] : { lo: 1, hi: ROWS, mid: 0 }
  const done = step > 0 && !on
  const rows = 10 ** size
  const pick = (v: number) => { setWant(v); setStep(0); setOn(false) }
  return (
    <>
      <Slider label="Find customer number" value={want} min={1} max={ROWS} step={1} onChange={pick} />
      <Button onClick={() => { setStep(0); setOn(true) }} disabled={on}><Play size={18} />Search both ways</Button>
      <div className="finds">
        <section>
          <h3>No index: read every row <output>{seen} read</output></h3>
          <ol className="cells" aria-hidden="true">{heap.map((v, i) => <li key={v} className={i < seen ? (v === want ? 'hit' : 'read') : ''}>{v}</li>)}</ol>
        </section>
        <section>
          <h3>Index: sorted, so halve it <output>{probed} read</output></h3>
          <ol className="cells" aria-hidden="true">{heap.map((_, i) => i + 1).map((v) => <li key={v} className={probed && probes.slice(0, probed).some((x) => x.mid === v) ? (v === want ? 'hit' : 'read') : v < range.lo || v > range.hi ? 'out' : ''}>{v}</li>)}</ol>
        </section>
      </div>
      <Say title={done ? `${scan} reads against ${probes.length}` : 'Same row, two ways to find it'}>
        {done ? 'Unless it knows there\'s only one match, a database without an index would even read on to the last row. The index has a price as well: it takes space, and every insert has to update it.'
          : 'Without an index, rows are simply stored in the order they arrived. An index is a second, sorted copy of one column that points to the rows.'}
      </Say>
      <Slider label="Now imagine a bigger table" value={size} min={2} max={9} step={1} show={`${rows.toLocaleString()} rows`} onChange={setSize} />
      <p className="total">Reading everything: <strong>{rows.toLocaleString()} rows</strong>. Halving: about <strong>{Math.ceil(Math.log2(rows))} looks</strong>.</p>
      <p className="fine">Real databases use a B-tree, which splits hundreds of ways at each level instead of two, so it's usually only 3 or 4 page reads.</p>
    </>
  )
}
