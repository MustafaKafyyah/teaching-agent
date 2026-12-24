import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { ArrowLeft, RotateCw } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import { Link } from 'wouter'
import { Roadie } from './Roadie.tsx'

export function Button({ tone = 'go', busy, children, className = '', disabled, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'go' | 'plain' | 'warn' | 'stop' | 'quiet'; busy?: boolean }) {
  return (
    <button type="button" className={`btn btn-${tone} ${className}`} disabled={disabled || busy} aria-busy={busy || undefined} {...p}>
      {busy && <span className="spinner" aria-hidden="true" />}{children}
    </button>
  )
}

export const Markdown = ({ children, inline }: { children: string; inline?: boolean }) => (
  <div className={inline ? 'md md-inline' : 'md'}>
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeHighlight]}
      components={{ a: ({ node: _n, ...a }) => <a {...a} target="_blank" rel="noreferrer" /> }}
    >{children}</ReactMarkdown>
  </div>
)

export function Meter({ value, label }: { value: number; label: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100)
  return <div className="meter" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}><span style={{ transform: `scaleX(${pct / 100})` }} /></div>
}

/** Waiting for the tutor: always says what is being made. */
export function Working({ title, lines }: { title: string; lines: string[] }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI((n) => Math.min(n + 1, lines.length - 1)), 4500)
    return () => clearInterval(t)
  }, [lines.length])
  return (
    <div className="state" role="status">
      <div className="state-road"><Roadie mood="thinking" size={132} /></div>
      <h1>{title}</h1>
      <p>{lines[i]}</p>
    </div>
  )
}

export function Problem({ error, retry, back }: { error: Error; retry?: () => void; back?: string }) {
  return (
    <div className="state" role="alert">
      <Roadie mood="oops" size={132} />
      <h1>We hit a bump</h1>
      <p>{error.message}</p>
      <div className="row center">
        {back && <Link href={back} className="btn btn-plain"><ArrowLeft size={20} />Go back</Link>}
        {retry && <Button onClick={retry}><RotateCw size={20} />Try again</Button>}
      </div>
    </div>
  )
}

export function Notice({ children }: { children: ReactNode }) {
  return <p className="notice" role="alert">{children}</p>
}

/** Moves keyboard and screen reader focus to new content when a step changes. */
export function useFocusOn<T extends HTMLElement>(key: unknown) {
  const ref = useRef<T>(null)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    ref.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }, [key])
  return ref
}
