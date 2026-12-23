import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { Link, useLocation } from 'wouter'
import { QuickCheck } from '../components/QuickCheck.tsx'
import { Roadie } from '../components/Roadie.tsx'
import { Button, Markdown, Meter, Notice, Problem, useFocusOn, Working } from '../components/ui.tsx'
import { api } from '../lib/api.ts'

export function ReviewPage({ id }: { id: string }) {
  const [, go] = useLocation()
  const cache = useQueryClient()
  const [at, setAt] = useState(0)
  const test = useQuery({ queryKey: ['assessment', id], queryFn: () => api.assessment(id) })
  const { data, error, refetch } = useQuery({ queryKey: ['review', id], queryFn: () => api.review(id), staleTime: Infinity })
  const retest = useMutation({ mutationFn: () => api.retest(id), onSuccess: (a) => { cache.setQueryData(['assessment', a.id], a); go(`/quiz/${a.id}`) } })
  const focus = useFocusOn<HTMLDivElement>(at)
  const back = test.data?.roadmap ? `/r/${test.data.roadmap}` : '/'
  if (error) return <Problem error={error} retry={() => void refetch()} back={back} />
  if (!data) return <Working title="Making a review just for you" lines={['Looking at what went wrong, and why.', 'Finding a different way to explain it.', 'Writing a fresh example.']} />
  if (retest.isPending) return <Working title="Writing new questions" lines={['Aiming at exactly what slipped.', 'Nearly there.']} />
  const item = data.items[at]
  const last = at === data.items.length - 1
  const canRetest = test.data && test.data.kind !== 'spaced' && test.data.verdict?.concepts.some((c) => c.score < 0.7)
  return (
    <div className="focus lesson">
      <header className="focus-bar">
        <Link href={back} className="icon-btn" aria-label="Leave the review"><X size={24} /></Link>
        <Meter value={(at + 1) / data.items.length} label="Review progress" /><span className="count">{at + 1} of {data.items.length}</span>
      </header>
      <main className="lesson-main">
        <div className="card" key={at} ref={focus} tabIndex={-1}>
          {at === 0 && <div className="lead"><Roadie size={84} /><Markdown>{data.intro}</Markdown></div>}
          <div className="gist gist-warn"><h1>{item.title}</h1><Markdown>{item.missed}</Markdown></div>
          {item.cards.map((c, i) => <section key={i}><h2>{c.heading}</h2><Markdown>{c.body}</Markdown></section>)}
          {item.check && <QuickCheck check={item.check} />}
        </div>
        {retest.error && <Notice>{retest.error.message}</Notice>}
      </main>
      <footer className="focus-foot">
        <Button tone="plain" disabled={!at} onClick={() => setAt(at - 1)}><ArrowLeft size={20} />Back</Button>
        {!last ? <Button onClick={() => setAt(at + 1)}>Next<ArrowRight size={20} /></Button>
          : canRetest ? <Button onClick={() => retest.mutate()}>Test me again<ArrowRight size={20} /></Button>
            : <Link className="btn btn-go" href={back}>Done</Link>}
      </footer>
    </div>
  )
}
