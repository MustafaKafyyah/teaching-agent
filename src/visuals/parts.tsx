import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  Bot, Box, Brain, ChartColumn, Clock, Cloud, CodeXml, Database, File, Globe, KeyRound, Laptop, Layers2, Lock, Mail, Search, Server, Settings2, ShieldCheck, User, Wrench, Zap,
  type LucideIcon,
} from 'lucide-react'
import type { Icon } from '../../shared/visual.ts'

const ICON: Record<Icon, LucideIcon> = {
  user: User, laptop: Laptop, globe: Globe, server: Server, database: Database, lock: Lock, key: KeyRound, cloud: Cloud, file: File, brain: Brain, bot: Bot, wrench: Wrench,
  queue: Layers2, cache: Zap, search: Search, shield: ShieldCheck, mail: Mail, gear: Settings2, chart: ChartColumn, code: CodeXml, clock: Clock, box: Box,
}
export function PartIcon({ name, size = 22 }: { name: Icon; size?: number }) {
  const I = ICON[name] ?? Box
  return <I size={size} aria-hidden="true" />
}

/** The room a picture has, so text inside it can stay at a readable size. */
export function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current!
    const seen = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)))
    seen.observe(el)
    return () => seen.disconnect()
  }, [])
  return [ref, width] as const
}

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Calls `tick` on a timer while `on`. */
export function useTicker(on: boolean, ms: number, tick: () => void) {
  const latest = useRef(tick)
  useEffect(() => { latest.current = tick })
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => latest.current(), ms)
    return () => clearInterval(t)
  }, [on, ms])
}

export function Slider({ label, value, show, min, max, step, onChange }: { label: string; value: number; show?: string; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className="slider">
      <span>{label}<output>{show ?? value}</output></span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={show} onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--at': `${((value - min) / (max - min)) * 100}%` } as CSSProperties} />
    </label>
  )
}

export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  )
}

/** What a simulator is showing right now, in words. */
export const Say = ({ title, children }: { title?: string; children: ReactNode }) => (
  <div className="say" aria-live="polite">{title && <h3>{title}</h3>}<p>{children}</p></div>
)
