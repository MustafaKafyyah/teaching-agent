import { lazy, Suspense } from 'react'
import { ArrowLeft, Play } from 'lucide-react'
import { Link } from 'wouter'
import { EXHIBITS, GROUPS } from '../../shared/scenes.ts'
import { Problem } from '../components/ui.tsx'

const VisualView = lazy(() => import('../visuals/VisualView.tsx'))

/** Every hand-made visual in one place, without opening a lesson. */
export function SeePage() {
  return (
    <main className="page see-page">
      <h1>See how things work</h1>
      <p className="see-intro">Moving pictures you can play, step through and poke at. They also turn up inside the lessons, where your tutor can draw one for anything that isn't here.</p>
      {GROUPS.map((g) => (
        <section key={g}>
          <h2>{g}</h2>
          <ul>{EXHIBITS.filter((e) => e.group === g).map((e) => <li key={e.id}><Link href={`/see/${e.id}`}><Play size={16} />{e.visual.title}</Link></li>)}</ul>
        </section>
      ))}
    </main>
  )
}

export function SeeOnePage({ id }: { id: string }) {
  const e = EXHIBITS.find((x) => x.id === id)
  if (!e) return <Problem error={new Error("There's no visual at this address.")} back="/see" />
  return (
    <main className="page see-one">
      <Link href="/see" className="back"><ArrowLeft size={18} />All visuals</Link>
      <div className="card">
        <h1>{e.visual.title}</h1>
        <Suspense fallback={<div className="picture-wait" />}><VisualView visual={e.visual} /></Suspense>
      </div>
    </main>
  )
}
