import { useState } from 'react'
import { Check, X } from 'lucide-react'
import type { QuickCheck as Quick } from '../../shared/types.ts'
import { useNumberKeys } from '../lib/keys.ts'
import { Markdown } from './ui.tsx'

/** An ungraded question inside a lesson. Wrong picks can simply try again. */
export function QuickCheck({ check, onRight }: { check: Quick; onRight?: () => void }) {
  const [tried, setTried] = useState<number[]>([])
  const right = tried.includes(check.answer)
  const last = tried.at(-1)
  const pick = (i: number) => {
    if (right || tried.includes(i)) return
    setTried([...tried, i])
    if (i === check.answer) onRight?.()
  }
  useNumberKeys(check.options.length, pick, !right)
  return (
    <div className="quick">
      <h2><Markdown inline>{check.question}</Markdown></h2>
      <div className="options">
        {check.options.map((o, i) => {
          const state = !tried.includes(i) ? '' : i === check.answer ? 'right' : 'wrong'
          return (
            <button key={i} type="button" className={`option ${state}`} disabled={right || state === 'wrong'}
              aria-keyshortcuts={String(i + 1)} onClick={() => pick(i)}>
              <span className="option-mark">{state === 'right' ? <Check size={18} /> : state === 'wrong' ? <X size={18} /> : i + 1}</span>
              <Markdown inline>{o}</Markdown>
            </button>
          )
        })}
      </div>
      <div aria-live="polite">
        {right ? <div className="quick-note good"><strong>That's it.</strong> <Markdown inline>{check.why}</Markdown></div>
          : last !== undefined && <div className="quick-note"><strong>Not quite.</strong> Have another go.</div>}
      </div>
    </div>
  )
}
