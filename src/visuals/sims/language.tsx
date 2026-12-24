import { useState } from 'react'
import { Dices } from 'lucide-react'
import { Button } from '../../components/ui.tsx'
import { Say, Slider, useWidth } from '../parts.tsx'

const WORDS: [string, number][] = [['mat', 3.2], ['floor', 2.6], ['sofa', 2.2], ['roof', 1.4], ['piano', 0.3], ['moon', -0.6]]

/** The order most tools use: temperature first, then top-k, then top-p, then share out what's left. */
export function nextWord(scores: number[], temperature: number, topK: number, topP: number): number[] {
  const biggest = Math.max(...scores)
  const heat = scores.map((s) => Math.exp((s - biggest) / temperature))
  const sum = heat.reduce((a, b) => a + b, 0)
  const p = heat.map((h) => h / sum)
  const order = p.map((_, i) => i).sort((a, b) => p[b] - p[a])
  const keep = new Set<number>()
  let running = 0
  for (const i of order.slice(0, topK)) {
    if (keep.size && running >= topP) break
    keep.add(i)
    running += p[i]
  }
  return p.map((v, i) => (keep.has(i) ? v / running : 0))
}

export function Sampling() {
  const [temperature, setTemperature] = useState(1)
  const [topK, setTopK] = useState(6)
  const [topP, setTopP] = useState(1)
  const [picks, setPicks] = useState<number[]>([])
  const p = nextWord(WORDS.map(([, s]) => s), temperature, topK, topP)
  const clear = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPicks([]) }
  const roll = (n: number) => setPicks((old) => [...old, ...Array.from({ length: n }, () => {
    let r = Math.random()
    const i = p.findIndex((v) => (r -= v) < 0)
    return i < 0 ? p.indexOf(Math.max(...p)) : i
  })])
  const alive = p.filter((v) => v > 0).length
  const last = picks.at(-1)
  return (
    <>
      <p className="line">The cat sat on the <strong>{last === undefined ? '...' : WORDS[last][0]}</strong></p>
      <ol className="bars">
        {WORDS.map(([w], i) => (
          <li key={w} className={p[i] === 0 ? 'cut' : last === i ? 'on' : ''}>
            <strong>{w}</strong><span className="fall"><i style={{ width: `${p[i] * 100}%` }} /></span>
            <output>{p[i] === 0 ? 'cut' : p[i] < 0.01 ? '<1%' : `${Math.round(p[i] * 100)}%`}</output>
            <small>{picks.length > 0 && `picked ${picks.filter((x) => x === i).length}`}</small>
          </li>
        ))}
      </ol>
      <div className="knobs">
        <Slider label="Temperature" value={temperature} min={0.1} max={2} step={0.1} show={temperature.toFixed(1)} onChange={clear(setTemperature)} />
        <Slider label="Top-k: keep this many" value={topK} min={1} max={6} step={1} onChange={clear(setTopK)} />
        <Slider label="Top-p: keep until this share" value={topP} min={0.1} max={1} step={0.05} show={`${Math.round(topP * 100)}%`} onChange={clear(setTopP)} />
      </div>
      <div className="row"><Button onClick={() => roll(1)}><Dices size={20} />Pick a word</Button><Button tone="plain" onClick={() => roll(50)}>Pick 50</Button></div>
      <Say title={alive === 1 ? 'Only one word left' : temperature <= 0.4 ? 'Safe and predictable' : temperature >= 1.5 ? 'Anything goes' : 'A bit of both'}>
        {alive === 1 ? 'With a single choice, the model says the same thing every time.'
          : temperature <= 0.4 ? 'A low temperature stretches the gaps, so the favourite nearly always wins. Good for code and facts.'
          : temperature >= 1.5 ? `A high temperature evens things out, so odd words get a real chance.${alive < 6 ? ' Top-k and top-p still cut off the strangest ones.' : ' Try lowering top-k to cut off the strangest ones.'}`
          : 'The model gives each possible next word a score, and the scores become chances. Then it rolls the dice, adds the word, and starts again.'}
      </Say>
      <p className="fine">Real models choose among many thousands of tokens. These scores are made up.</p>
    </>
  )
}

const MAP: { word: string; x: number; y: number }[] = [
  { word: 'cat', x: 11, y: 21 }, { word: 'kitten', x: 18, y: 9 }, { word: 'dog', x: 25, y: 28 }, { word: 'horse', x: 37, y: 15 },
  { word: 'pizza', x: 72, y: 13 }, { word: 'pasta', x: 87, y: 24 }, { word: 'bread', x: 70, y: 34 },
  { word: 'refund', x: 18, y: 74 }, { word: 'money back', x: 32, y: 86 }, { word: 'return an item', x: 25, y: 61 }, { word: 'invoice', x: 45, y: 73 },
  { word: 'laptop', x: 75, y: 64 }, { word: 'keyboard', x: 84, y: 77 }, { word: 'server', x: 66, y: 89 },
]

export function Embeddings() {
  const [ref, width] = useWidth()
  const [at, setAt] = useState(7)
  const [k, setK] = useState(3)
  const height = 330
  const q = MAP[at]
  // Compare in the space as drawn, so "nearest" is what the eye sees too.
  const far = (i: number) => Math.hypot((MAP[i].x - q.x) * 1.6, MAP[i].y - q.y)
  const near = MAP.map((_, i) => i).filter((i) => i !== at).sort((a, b) => far(a) - far(b)).slice(0, k)
  return (
    <>
      <div ref={ref} className="space" style={{ height }}>
        <svg width={width} height={height} aria-hidden="true">
          {near.map((i) => <line key={`${at}/${i}`} x1={(q.x / 100) * width} y1={(q.y / 100) * height} x2={(MAP[i].x / 100) * width} y2={(MAP[i].y / 100) * height} />)}
        </svg>
        {MAP.map((m, i) => (
          <button key={m.word} type="button" className={i === at ? 'asked' : near.includes(i) ? 'on' : ''} aria-pressed={i === at} style={{ left: `${m.x}%`, top: `${m.y}%` }} onClick={() => setAt(i)}>{m.word}</button>
        ))}
      </div>
      <Slider label="How many matches to return" value={k} min={1} max={5} step={1} onChange={setK} />
      <Say title={`Closest to "${q.word}": ${near.map((i) => MAP[i].word).join(', ')}`}>
        {q.word === 'refund' ? 'None of these share a word with "refund", yet they\'re about the same thing. Keyword search would have missed them. Choose another word to search from there.'
          : k > 3 ? 'Asking for more matches always returns more, even when the extra ones have little to do with the question. That\'s why real systems also set a minimum closeness.'
          : 'Things used in similar ways end up near each other, so searching by meaning becomes finding the nearest points.'}
      </Say>
      <p className="fine">Drawn by hand on a flat map. Real embeddings use hundreds or thousands of numbers per word, and measure closeness by angle.</p>
    </>
  )
}
