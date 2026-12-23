import { lazy, Suspense, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import confetti from 'canvas-confetti'
import { ArrowLeft, Check } from 'lucide-react'
import { Link } from 'wouter'
import type { Project } from '../../shared/types.ts'
import { Roadie } from '../components/Roadie.tsx'
import { Button, Markdown, Notice, Problem, Working } from '../components/ui.tsx'
import { api } from '../lib/api.ts'

const CodeEditor = lazy(() => import('../components/CodeEditor.tsx'))

export function ProjectPage({ slug, slot }: { slug: string; slot: string }) {
  const { data, error, refetch } = useQuery({ queryKey: ['project', slug, slot], queryFn: () => api.project(slug, slot), staleTime: Infinity })
  if (error) return <Problem error={error} retry={() => void refetch()} back={`/r/${slug}`} />
  if (!data) return <Working title="Planning a mini project" lines={['Looking at your last few stops.', 'Finding something small worth building.', 'Laying out the steps.']} />
  return <Workbench slug={slug} project={data} />
}

function Workbench({ slug, project: p }: { slug: string; project: Project }) {
  const cache = useQueryClient()
  const [work, setWork] = useState(p.submission)
  const submit = useMutation({
    mutationFn: (review: boolean) => api.submitProject(slug, p.id, work, review),
    onSuccess: (saved, review) => {
      cache.setQueryData(['project', slug, p.id], saved)
      void cache.invalidateQueries({ queryKey: ['roadmap', slug] })
      if (review && saved.feedback?.passed) void confetti({ particleCount: 140, spread: 100, origin: { y: 0.6 }, disableForReducedMotion: true })
    },
  })
  const saving = submit.isPending && !submit.variables
  const f = p.feedback
  return (
    <main className="page project">
      <Link href={`/r/${slug}`} className="back"><ArrowLeft size={20} />Back to the map</Link>
      <h1>{p.title}</h1>
      <p className="project-brief">{p.brief}</p>
      <div className="project-grid">
        <aside>
          <h2>Steps</h2>
          <ol className="steps">{p.steps.map((s, i) => <li key={i}><Markdown inline>{s}</Markdown></li>)}</ol>
          <h2>Done when</h2>
          <ul className="done-when">{p.doneWhen.map((d, i) => <li key={i}><Check size={18} /><Markdown inline>{d}</Markdown></li>)}</ul>
          <p className="fine">Uses {p.stopTitles.join(', ')}.</p>
        </aside>
        <section aria-label="Your work">
          <Suspense fallback={<div className="editor editor-loading">Opening the editor</div>}><CodeEditor value={work} onChange={setWork} language={p.language.toLowerCase()} label="Your work" /></Suspense>
          {submit.error && <Notice>{submit.error.message}</Notice>}
          <div className="row">
            <Button className="btn-big" busy={submit.isPending && submit.variables} disabled={saving || !work.trim()} onClick={() => submit.mutate(true)}>{submit.isPending && submit.variables ? 'Reading your work' : 'Get feedback'}</Button>
            <Button tone="plain" className="btn-big" busy={saving} disabled={submit.isPending || work === p.submission} onClick={() => submit.mutate(false)}>{work === p.submission ? 'Saved' : 'Save draft'}</Button>
          </div>
          {f && (
            <div className={`feedback ${f.passed ? 'good' : 'partial'}`} role="status">
              <Roadie size={84} mood={f.passed ? 'cheer' : 'happy'} />
              <div>
                <h2>{f.passed ? 'Project complete' : 'Good start, not done yet'}</h2>
                <Markdown>{f.summary}</Markdown>
                <h3>What works</h3><ul>{f.strengths.map((s, i) => <li key={i}><Markdown inline>{s}</Markdown></li>)}</ul>
                {f.improve.length > 0 && <><h3>{f.passed ? 'To make it better' : 'Do next'}</h3><ul>{f.improve.map((s, i) => <li key={i}><Markdown inline>{s}</Markdown></li>)}</ul></>}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
