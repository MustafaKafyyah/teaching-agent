import { lazy, Suspense, useState, type ReactNode } from 'react'
import { Check, Mic, RotateCcw, Square, X } from 'lucide-react'
import type { Answer, Grade, Question } from '../../shared/types.ts'
import { Markdown, Notice } from '../components/ui.tsx'
import type { RunReport } from '../lib/runner.ts'
import { useNumberKeys } from '../lib/keys.ts'
import { useSpeech } from '../lib/speech.ts'

const CodeEditor = lazy(() => import('../components/CodeEditor.tsx'))
type Of<T> = Question extends infer Q ? (Q extends { type: infer K } ? (T extends K ? Q : K extends T ? Q : never) : never) : never
/** null means the answer isn't complete enough to check yet. */
interface Props<Q> {
  q: Q
  answer: Answer | null
  onAnswer: (a: Answer | null) => void
  /** Answer and check in one go, for questions where a single press says it all. */
  onCommit: (a: Answer) => void
  /** True while an answer is being checked. */
  busy: boolean
  grade: Grade | null
}

/** Questions answered with one press, so they need no Check button. */
export const isInstant = (q: Question) => q.type === 'mcq' || q.type === 'true_false'

export function QuestionInput({ report, ...p }: Props<Question> & { report: RunReport | null }): ReactNode {
  const { q } = p
  switch (q.type) {
    case 'mcq':
    case 'multi_select': return <Choice {...p} q={q} />
    case 'true_false': return <TrueFalse {...p} q={q} />
    case 'fill_blank': return <Blank {...p} q={q} />
    case 'short_answer': return <Written {...p} q={q} />
    case 'voice': return <Voice {...p} q={q} />
    case 'code': return <Code {...p} q={q} report={report} />
    case 'match': return <Match {...p} q={q} />
    case 'order': return <Order {...p} q={q} />
  }
}

function Choice({ q, answer, onAnswer, onCommit, busy, grade }: Props<Of<'mcq' | 'multi_select'>>) {
  const picked = answer?.kind === 'choice' ? answer.indexes : []
  const many = q.type === 'multi_select'
  const correct = grade?.correct.split('\n') ?? []
  const pick = (i: number) => {
    if (!many) return onCommit({ kind: 'choice', indexes: [i] })
    const next = picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i]
    onAnswer(next.length ? { kind: 'choice', indexes: next } : null)
  }
  const locked = !!grade || busy
  useNumberKeys(q.options.length, pick, !locked)
  return (
    <div className="options" role="group" aria-label="Answers">
      {q.options.map((o, i) => {
        const on = picked.includes(i)
        const state = !grade ? (on ? 'on' : '') : correct.includes(o) ? 'right' : on ? 'wrong' : ''
        return (
          <button key={i} type="button" {...(many ? { role: 'checkbox', 'aria-checked': on } : {})} aria-keyshortcuts={String(i + 1)} className={`option ${state}`} disabled={locked} onClick={() => pick(i)}>
            <span className={`option-mark ${many ? 'square' : ''}`}>{state === 'right' ? <Check size={18} /> : state === 'wrong' ? <X size={18} /> : many && on ? <Check size={18} /> : i + 1}</span>
            <Markdown inline>{o}</Markdown>
          </button>
        )
      })}
    </div>
  )
}

function TrueFalse({ answer, onCommit, busy, grade }: Props<Of<'true_false'>>) {
  const value = answer?.kind === 'bool' ? answer.value : null
  const locked = !!grade || busy
  useNumberKeys(2, (i) => onCommit({ kind: 'bool', value: i === 0 }), !locked)
  return (
    <div className="truths" role="group" aria-label="True or false">
      {[true, false].map((v) => {
        const right = grade && grade.correct === (v ? 'True' : 'False')
        return (
          <button key={String(v)} type="button" aria-keyshortcuts={v ? '1' : '2'} disabled={locked}
            className={`truth ${grade ? (right ? 'right' : value === v ? 'wrong' : '') : value === v ? 'on' : ''}`} onClick={() => onCommit({ kind: 'bool', value: v })}>
            <span className="option-mark">{v ? 1 : 2}</span>
            {v ? <Check size={36} strokeWidth={3} /> : <X size={36} strokeWidth={3} />}{v ? 'True' : 'False'}
          </button>
        )
      })}
    </div>
  )
}

function Blank({ q, answer, onAnswer, onCommit, busy, grade }: Props<Of<'fill_blank'>>) {
  const value = answer?.kind === 'text' ? answer.value : ''
  const [before, after] = q.sentence.split('___')
  const set = (v: string) => onAnswer(v.trim() ? { kind: 'text', value: v } : null)
  const locked = !!grade || busy
  const choose = (i: number) => onCommit({ kind: 'text', value: q.wordBank[i] })
  useNumberKeys(q.wordBank.length, choose, !locked)
  return (
    <div className="blank">
      <p className="blank-line">
        {before}
        <input value={value} onChange={(e) => set(e.target.value)} disabled={locked} aria-label="Missing word" autoComplete="off" autoCapitalize="off" spellCheck={false}
          className={grade ? (grade.score >= 0.99 ? 'right' : 'wrong') : ''} style={{ width: `${Math.max(7, value.length + 2)}ch` }} />
        {after}
      </p>
      {q.wordBank.length > 0 && (
        <div className="bank" role="group" aria-label="Word bank">
          {q.wordBank.map((w, i) => <button key={w} type="button" className="chip" aria-pressed={value === w} aria-keyshortcuts={String(i + 1)} disabled={locked} onClick={() => choose(i)}><span className="key">{i + 1}</span>{w}</button>)}
        </div>
      )}
    </div>
  )
}

function Written({ answer, onAnswer, grade }: Props<Of<'short_answer'>>) {
  const value = answer?.kind === 'text' ? answer.value : ''
  return <textarea className="written" rows={4} value={value} disabled={!!grade} placeholder="A sentence or two in your own words" aria-label="Your answer" onChange={(e) => onAnswer(e.target.value.trim() ? { kind: 'text', value: e.target.value } : null)} />
}

function Voice({ answer, onAnswer, grade }: Props<Of<'voice'>>) {
  const value = answer?.kind === 'text' ? answer.value : ''
  const set = (t: string) => onAnswer(t.trim() ? { kind: 'text', value: t } : null)
  const mic = useSpeech(value, set)
  return (
    <div className="voice">
      {mic.supported && !grade && (
        <div className="voice-mic">
          <button type="button" className={`mic ${mic.listening ? 'live' : ''}`} aria-pressed={mic.listening} aria-label={mic.listening ? 'Stop recording' : 'Start recording'} onClick={mic.listening ? mic.stop : mic.start}>
            {mic.listening ? <Square size={28} fill="currentColor" /> : <Mic size={34} />}
          </button>
          <p aria-live="polite">{mic.listening ? (mic.interim || 'Listening. Press stop when you’re done.') : value ? 'Fix anything that was misheard, or record more.' : 'Press the microphone and explain it out loud.'}</p>
        </div>
      )}
      {!mic.supported && !grade && <Notice>This browser can't transcribe speech. Type what you'd say, or open the app in Chrome, Edge or Safari.</Notice>}
      {mic.problem && <Notice>{mic.problem}</Notice>}
      <textarea className="written" rows={4} value={value} disabled={!!grade || mic.listening} placeholder="Your words appear here. You can type instead." aria-label="Transcript of your answer" onChange={(e) => set(e.target.value)} />
      {mic.supported && !grade && <p className="fine">Your browser does the transcription. Some browsers, such as Chrome, send the audio to their own speech service to do it.</p>}
    </div>
  )
}

function Code({ q, answer, onAnswer, grade, report }: Props<Of<'code'>> & { report: RunReport | null }) {
  const [start] = useState(q.starter)
  const value = answer?.kind === 'code' ? answer.value : start
  return (
    <div className="code-q">
      <Suspense fallback={<div className="editor editor-loading">Opening the editor</div>}>
        <CodeEditor value={value} language={q.language} readOnly={!!grade} label={`${q.language} code`}
          onChange={(v) => onAnswer(v.trim() && v !== start ? { kind: 'code', value: v, run: { ran: false, passed: 0, total: 0, output: '' } } : null)} />
      </Suspense>
      {q.tests.length > 0 ? (
        <div className="checks">
          <h3>Checks</h3>
          {report?.error && <Notice>{report.error}</Notice>}
          <ul>
            {q.tests.map((t, i) => {
              const o = report?.outcomes[i]
              return (
                <li key={i} className={o ? (o.ok ? 'pass' : 'fail') : ''}>
                  {o && (o.ok ? <Check size={18} aria-label="Passed" /> : <X size={18} aria-label="Failed" />)}
                  <code>{t.call}</code> should give <code>{t.expected}</code>{o && !o.ok && <> but gave <code>{o.actual}</code></>}
                </li>
              )
            })}
          </ul>
        </div>
      ) : <p className="fine">Roadie will read this one, since {q.language} can't run in the browser.</p>}
    </div>
  )
}

function Match({ q, answer, onAnswer, grade }: Props<Of<'match'>>) {
  // pairs[left] = right, or -1 while unmatched.
  const [pairs, setPairs] = useState<number[]>(() => answer?.kind === 'sequence' ? answer.indexes : q.left.map(() => -1))
  const [held, setHeld] = useState<{ side: 'l' | 'r'; i: number } | null>(null)
  const correct = grade?.correct.split('\n') ?? []
  const update = (next: number[]) => {
    setPairs(next)
    onAnswer(next.includes(-1) ? null : { kind: 'sequence', indexes: next })
  }
  const press = (side: 'l' | 'r', i: number) => {
    const l = side === 'l' ? i : pairs.indexOf(i)
    if (l >= 0 && pairs[l] !== -1) { update(pairs.map((r, k) => (k === l ? -1 : r))); setHeld(null); return }
    if (!held || held.side === side) { setHeld(held?.i === i && held.side === side ? null : { side, i }); return }
    const [left, right] = side === 'l' ? [i, held.i] : [held.i, i]
    update(pairs.map((r, k) => (k === left ? right : r)))
    setHeld(null)
  }
  const cell = (side: 'l' | 'r', i: number, label: string) => {
    const pair = side === 'l' ? (pairs[i] === -1 ? -1 : i) : pairs.indexOf(i)
    const ok = grade && pair >= 0 && correct.includes(`${q.left[pair]} → ${q.right[pairs[pair]]}`)
    return (
      <button key={i} type="button" disabled={!!grade} aria-pressed={held?.side === side && held.i === i}
        className={`tile ${pair >= 0 ? `pair pair-${pair % 6}` : ''} ${held?.side === side && held.i === i ? 'held' : ''} ${grade ? (ok ? 'right' : 'wrong') : ''}`} onClick={() => press(side, i)}>
        {pair >= 0 && <span className="pair-no" aria-label={`Pair ${pair + 1}`}>{pair + 1}</span>}
        <Markdown inline>{label}</Markdown>
      </button>
    )
  }
  return (
    <>
      <div className="match">
        <div role="group" aria-label="Left column">{q.left.map((l, i) => cell('l', i, l))}</div>
        <div role="group" aria-label="Right column">{q.right.map((r, i) => cell('r', i, r))}</div>
      </div>
      {!grade && <p className="fine">Pick one from each side to pair them. Press a pair to undo it.</p>}
    </>
  )
}

function Order({ q, answer, onAnswer, grade }: Props<Of<'order'>>) {
  const [chosen, setChosen] = useState<number[]>(() => answer?.kind === 'sequence' ? answer.indexes : [])
  const correct = grade?.correct.split('\n').map((l) => l.replace(/^\d+\. /, '')) ?? []
  const update = (next: number[]) => {
    setChosen(next)
    onAnswer(next.length === q.items.length ? { kind: 'sequence', indexes: next } : null)
  }
  return (
    <div className="order">
      <ol aria-label="Your order">
        {q.items.map((_, slot) => {
          const item = chosen[slot]
          return (
            <li key={slot}>
              <span className="order-no">{slot + 1}</span>
              {item === undefined ? <span className="order-empty" /> : (
                <button type="button" className={`tile ${grade ? (correct[slot] === q.items[item] ? 'right' : 'wrong') : 'on'}`} disabled={!!grade} onClick={() => update(chosen.filter((c) => c !== item))}><Markdown inline>{q.items[item]}</Markdown></button>
              )}
            </li>
          )
        })}
      </ol>
      {!grade && chosen.length < q.items.length && (
        <div className="order-pool" role="group" aria-label="Steps to place">
          {q.items.map((text, i) => !chosen.includes(i) && <button key={i} type="button" className="tile" onClick={() => update([...chosen, i])}><Markdown inline>{text}</Markdown></button>)}
        </div>
      )}
      {!grade && <p className="fine">Press the steps in order. Press a placed step to take it back. {chosen.length > 0 && <button type="button" className="link" onClick={() => update([])}><RotateCcw size={14} />Start over</button>}</p>}
    </div>
  )
}
