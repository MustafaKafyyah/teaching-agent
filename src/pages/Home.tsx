import { useQuery } from '@tanstack/react-query'
import { ArrowRight, RefreshCw } from 'lucide-react'
import { Link } from 'wouter'
import { Roadie } from '../components/Roadie.tsx'
import { Meter, Problem } from '../components/ui.tsx'
import { api } from '../lib/api.ts'
import type { RoadmapSummary } from '../../shared/types.ts'

const when = (t: number) => {
  const days = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000)
  return days <= 0 ? 'later today' : days === 1 ? 'tomorrow' : `in ${days} days`
}

const Sign = ({ r }: { r: RoadmapSummary }) => (
  <Link href={`/r/${r.slug}`} className="sign">
    <span className="sign-title">{r.title}</span>
    {r.loaded ? (
      <>
        <Meter value={r.total ? r.done / r.total : 0} label={`${r.title} progress`} />
        <span className="sign-note">{r.done} of {r.total} stops{r.known > 0 && `, ${r.known} ideas known`}</span>
      </>
    ) : <span className="sign-note">Not opened yet</span>}
    <ArrowRight className="sign-arrow" size={24} />
  </Link>
)

/** One roadmap that comes in two versions, like a sign with two destinations. */
const TwoWaySign = ({ friendly, detailed }: { friendly: RoadmapSummary; detailed: RoadmapSummary }) => (
  <div className="sign two-way">
    <span className="sign-title">{detailed.title}</span>
    {([['Beginner friendly', friendly], ['Detailed', detailed]] as const).map(([name, r]) => (
      <Link key={r.slug} href={`/r/${r.slug}`} aria-label={`${detailed.title}, ${name.toLowerCase()}, ${r.loaded ? `${r.done} of ${r.total} stops` : 'not opened yet'}`}>
        <strong>{name}</strong><span>{r.loaded ? `${r.done} of ${r.total} stops` : 'Not opened yet'}</span><ArrowRight size={20} />
      </Link>
    ))}
  </div>
)

export function HomePage() {
  const { data, error, refetch } = useQuery({ queryKey: ['home'], queryFn: api.home, staleTime: 0 })
  if (error) return <Problem error={error} retry={() => void refetch()} />
  if (!data) return <main className="page" aria-busy="true" />
  const current = data.roadmaps.filter((r) => r.started && r.nextStop).sort((a, b) => (b.lastOpened ?? 0) - (a.lastOpened ?? 0))[0]
  return (
    <main className="home">
      <section className="hero">
        <div className="hero-text">
          {current ? (
            <>
              <h1>Next stop: {current.nextStop!.title}</h1>
              <p>You're {current.done} of {current.total} stops into {current.title}.</p>
              <div className="row">
                <Link className="btn btn-go btn-big" href={`/r/${current.slug}/s/${encodeURIComponent(current.nextStop!.id)}`}>Keep going<ArrowRight size={22} /></Link>
                <Link className="btn btn-plain btn-big" href={`/r/${current.slug}`}>See the map</Link>
              </div>
            </>
          ) : (
            <>
              <h1>Where do you want to go?</h1>
              <p>Pick a roadmap. I'll teach it in short stops, test you along the way, and tell you when you're ready to move on.</p>
            </>
          )}
        </div>
        <div className="hero-art"><Roadie size={190} mood={current ? 'cheer' : 'happy'} /></div>
      </section>
      <div className="home-body">
        {data.due > 0 ? (
          <Link href="/spaced" className="due">
            <RefreshCw size={26} />
            <span><strong>{data.due} {data.due === 1 ? 'idea is' : 'ideas are'} about to fade</strong> A quick review now will make {data.due === 1 ? 'it' : 'them'} stick.</span>
            <span className="due-go">Review<ArrowRight size={20} /></span>
          </Link>
        ) : data.nextDueAt && <p className="calm">Nothing to review right now. Next review {when(data.nextDueAt)}.</p>}
        <h2>Your roadmaps</h2>
        <ul className="signs">
          {data.roadmaps.filter((r) => !r.friendlyOf).map((r) => {
            const friendly = data.roadmaps.find((f) => f.friendlyOf === r.slug)
            return <li key={r.slug}>{friendly ? <TwoWaySign friendly={friendly} detailed={r} /> : <Sign r={r} />}</li>
          })}
        </ul>
        <p className="fine">Roadmaps come from <a href="https://roadmap.sh" target="_blank" rel="noreferrer">roadmap.sh</a> and stay on this computer for your personal use.</p>
      </div>
    </main>
  )
}
