import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import confetti from 'canvas-confetti'
import { ArrowRight, Check, Code, ListOrdered, Mic, PenLine, RotateCw, Shuffle, SquareCheck, TextCursorInput, ToggleLeft, X } from 'lucide-react'
import { Link, useLocation } from 'wouter'
import type { Answer, Assessment, Grade, Question, QuestionType } from '../../shared/types.ts'
import { Roadie } from '../components/Roadie.tsx'
import { Button, Markdown, Meter, Notice, Problem, useFocusOn, Working } from '../components/ui.tsx'
import { api } from '../lib/api.ts'
import { judge, type RunReport } from '../lib/runner.ts'
import { isInstant, QuestionInput } from '../questions/QuestionInput.tsx'
import { LEVELS } from './Roadmap.tsx'

const KIND: Record<QuestionType, [typeof Check, string]> = {
  mcq: [Check, 'Pick one'], multi_select: [SquareCheck, 'Pick all that apply'], true_false: [ToggleLeft, 'True or false'],
  fill_blank: [TextCursorInput, 'Fill in the blank'], short_answer: [PenLine, 'In your own words'], code: [Code, 'Finish the code'],
  voice: [Mic, 'Say it out loud'], match: [Shuffle, 'Match them up'], order: [ListOrdered, 'Put in order'],
}
const calmMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const COLORS = ['#ffc21a', '#f4523b', '#0b8a43', '#2b8be0']

export function TestPage({ slug, stopId }: { slug: string; stopId: string }) {
  const { data, error, refetch } = useQuery({ queryKey: ['test', slug, stopId], queryFn: () => api.test(slug, stopId), staleTime: Infinity })
  return <Starting data={data} error={error} retry={() => void refetch()} back={`/r/${slug}`} forget={['test', slug, stopId]} />
}
export function SpacedPage() {
  const { data, error, refetch } = useQuery({ queryKey: ['spaced'], queryFn: api.spaced, staleTime: Infinity })
  return <Starting data={data} error={error} retry={() => void refetch()} back="/" forget={['spaced']} />
}
function Starting({ data, error, retry, back, forget }: { data?: Assessment; error: Error | null; retry: () => void; back: string; forget: string[] }) {
  const [, go] = useLocation()
  const cache = useQueryClient()
  useEffect(() => {
    if (!data) return
    cache.removeQueries({ queryKey: forget })
    go(`/quiz/${data.id}`, { replace: true })
  }, [data]) // eslint-disable-line
  if (error) return <Problem error={error} retry={retry} back={back} />
  return <Working title="Writing your questions" lines={['Covering each idea at least once.', 'Mixing up the question types.', 'Double-checking the answers.']} />
}

export function QuizPage({ id }: { id: string }) {
  const { data, error, refetch } = useQuery({ queryKey: ['assessment', id], queryFn: () => api.assessment(id), staleTime: 0 })
  if (error) return <Problem error={error} retry={() => void refetch()} back="/" />
  if (!data) return <main className="page" aria-busy="true" />
  if (data.finished) return data.kind === 'placement' ? <PlacementDone a={data} /> : <Result a={data} />
  return <Runner a={data} />
}

function Runner({ a }: { a: Assessment }) {
  const cache = useQueryClient()
  const [index, setIndex] = useState(() => { const i = a.questions.findIndex((q) => !q.grade); return i < 0 ? a.questions.length : i })
  const [seenFollowUp, setSeenFollowUp] = useState(false)
  const advance = useMutation({
    mutationFn: () => api.advance(a.id),
    onSuccess: (next) => {
      cache.setQueryData(['assessment', a.id], next)
      for (const k of ['home', 'roadmap', 'lesson']) void cache.invalidateQueries({ queryKey: [k] })
    },
  })
  const done = index >= a.questions.length
  useEffect(() => { if (done && !advance.isPending && !advance.error) advance.mutate() }, [done]) // eslint-disable-line

  const back = a.roadmap ? `/r/${a.roadmap}` : '/'
  if (done && advance.error) return <Problem error={advance.error} retry={() => advance.mutate()} back={back} />
  if (done) return <Working title="Looking over your answers" lines={['Seeing what you know well.', 'Working out what to do next.']} />
  const followUpStart = a.followUp ? a.questions.findIndex((q) => !q.grade) : -1
  if (!seenFollowUp && followUpStart === index) {
    return (
      <main className="state">
        <Roadie mood="thinking" size={132} />
        <h1>Just checking a few things</h1>
        <p>I couldn't tell whether you've got these yet, so here's another way in: {a.followUp}.</p>
        <Button className="btn-big" onClick={() => setSeenFollowUp(true)}>Show me</Button>
      </main>
    )
  }
  const { question } = a.questions[index]
  return <Ask key={question.id} a={a} question={question} index={index} back={back} onNext={() => setIndex(index + 1)} />
}

function Ask({ a, question, index, back, onNext }: { a: Assessment; question: Question; index: number; back: string; onNext: () => void }) {
  const cache = useQueryClient()
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [report, setReport] = useState<RunReport | null>(null)
  const [stage, setStage] = useState<'running' | 'grading' | null>(null)
  const submit = useMutation({
    mutationFn: async (given: Answer): Promise<Grade> => {
      let final = given
      if (given.kind === 'code' && question.type === 'code') {
        setStage('running')
        const { run, report } = await judge(question.language, given.value, question.tests, async () => (await api.solution(a.id, question.id)).code)
        setReport(report)
        final = { ...given, run }
      }
      setStage('grading')
      const grade = await api.answer(a.id, question.id, final)
      cache.setQueryData<Assessment>(['assessment', a.id], (old) => old && { ...old, questions: old.questions.map((q) => (q.question.id === question.id ? { ...q, answer: final, grade } : q)) })
      return grade
    },
    onSuccess: (g) => { if (g.score >= 0.99 && !calmMotion()) void confetti({ particleCount: 36, spread: 70, startVelocity: 28, origin: { y: 0.85 }, colors: COLORS, disableForReducedMotion: true }) },
    onSettled: () => setStage(null),
  })
  const grade = submit.data ?? null
  const commit = (given: Answer) => { setAnswer(given); submit.mutate(given) }
  const [Icon, label] = KIND[question.type]
  const focus = useFocusOn<HTMLHeadingElement>(question.id)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return
      const el = e.target as HTMLElement
      // Enter keeps its normal meaning on buttons and in anything multi-line.
      // Except tick boxes: number keys and Space tick them, so Enter can check the answer.
      if (el.closest('button:not([role=checkbox]), a, textarea, .cm-editor')) return
      e.preventDefault()
      if (grade) onNext()
      else if (answer && !submit.isPending) submit.mutate(answer)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const tone = !grade ? '' : grade.score >= 0.85 ? 'good' : grade.score >= 0.4 ? 'partial' : 'bad'
  const showCorrect = grade && grade.score < 0.85
  return (
    <div className="focus quiz">
      <header className="focus-bar">
        <Link href={back} className="icon-btn" aria-label="Leave. Your answers are saved."><X size={24} /></Link>
        <Meter value={(index + (grade ? 1 : 0)) / a.questions.length} label="Test progress" />
        <span className="count">{index + 1} of {a.questions.length}</span>
      </header>
      <main className="quiz-main">
        <p className="q-kind"><Icon size={18} />{label}</p>
        <h1 ref={focus} tabIndex={-1}><Markdown>{question.prompt}</Markdown></h1>
        {question.snippet && <Markdown>{question.snippet.includes('```') ? question.snippet : `\`\`\`\n${question.snippet}\n\`\`\``}</Markdown>}
        <QuestionInput q={question} answer={answer} onAnswer={setAnswer} onCommit={commit} busy={submit.isPending} grade={grade} report={report} />
        {submit.error && <Notice>{submit.error.message}</Notice>}
      </main>
      <footer className={`verdict-bar ${tone}`} aria-live="polite">
        {grade ? (
          <>
            <Roadie size={76} mood={tone === 'good' ? 'cheer' : tone === 'bad' ? 'oops' : 'happy'} />
            <div className="verdict-text">
              <h2>{tone === 'good' ? 'Nice, you got it' : tone === 'partial' ? 'Partly there' : answer?.kind && submit.variables?.kind !== 'skip' ? 'Not this time' : "Good to know. Here's the answer"}</h2>
              <Markdown>{grade.feedback}</Markdown>
              {showCorrect && <div className="answer-was"><strong>{question.type === 'code' || question.type === 'short_answer' || question.type === 'voice' ? 'One good answer' : 'Answer'}</strong>{question.type === 'code' ? <pre><code>{grade.correct}</code></pre> : grade.correct.split('\n').map((l, i) => <Markdown key={i} inline>{l}</Markdown>)}</div>}
            </div>
            <Button className="btn-big" autoFocus onClick={onNext}>Continue<ArrowRight size={20} /></Button>
          </>
        ) : (
          <>
            <Button tone="quiet" disabled={submit.isPending} onClick={() => submit.mutate({ kind: 'skip' })}>I don't know</Button>
            {isInstant(question) ? <p className="fine">Click an answer, or press its number</p> : <Button className="btn-big" disabled={!answer} busy={submit.isPending} onClick={() => submit.mutate(answer!)}>
              {stage === 'running' ? 'Running your code' : stage === 'grading' && submit.isPending ? 'Reading your answer' : question.type === 'code' && question.tests.length ? 'Run and check' : 'Check'}
            </Button>}
          </>
        )}
      </footer>
    </div>
  )
}

function Result({ a }: { a: Assessment }) {
  const v = a.verdict!
  const [, go] = useLocation()
  const cache = useQueryClient()
  const map = useQuery({ queryKey: ['roadmap', a.roadmap], queryFn: () => api.roadmap(a.roadmap!), enabled: !!a.roadmap })
  const cont = useMutation({ mutationFn: () => api.continueAnyway(a.roadmap!, a.stopId!), onSuccess: (m) => { cache.setQueryData(['roadmap', a.roadmap], m); go(m.nextStopId ? `/r/${m.slug}/s/${encodeURIComponent(m.nextStopId)}` : `/r/${m.slug}`) } })
  const missed = a.questions.some((q) => q.grade && q.grade.score < 0.7)
  useEffect(() => {
    if (v.ready && !calmMotion()) void confetti({ particleCount: 140, spread: 100, origin: { y: 0.55 }, colors: COLORS, disableForReducedMotion: true })
  }, [v.ready])
  const nextStop = map.data?.stops.find((s) => s.id === map.data.nextStopId)
  return (
    <main className="page narrow result">
      <Roadie size={150} mood={v.ready ? 'cheer' : 'happy'} />
      <h1>{v.headline}</h1>
      <div className="result-msg"><Markdown>{v.message}</Markdown></div>
      <ul className="mastery">
        {v.concepts.map((c) => (
          <li key={c.key}><span>{c.title}</span><Meter value={c.score} label={c.title} /><span className={`grade ${c.score >= 0.7 ? 'ok' : 'low'}`}>{c.score >= 0.85 ? 'Solid' : c.score >= 0.7 ? 'Good' : c.score >= 0.4 ? 'Shaky' : 'Missed'}</span></li>
        ))}
      </ul>
      {cont.error && <Notice>{cont.error.message}</Notice>}
      <div className="stack">
        {!v.ready && missed && <Link className="btn btn-warn btn-big" href={`/quiz/${a.id}/review`}><RotateCw size={20} />Review what I missed</Link>}
        {a.kind === 'spaced' ? <Link className={`btn btn-big ${v.ready ? 'btn-go' : 'btn-plain'}`} href="/">Done for now</Link>
          : v.ready ? (nextStop
              ? <Link className="btn btn-go btn-big" href={`/r/${a.roadmap}/s/${encodeURIComponent(nextStop.id)}`}>Next stop: {nextStop.title}<ArrowRight size={20} /></Link>
              : <Link className="btn btn-go btn-big" href={`/r/${a.roadmap}`}>See the map</Link>)
            : <Button tone="plain" className="btn-big" busy={cont.isPending} onClick={() => cont.mutate()}>Move on anyway</Button>}
        {v.ready && missed && <Link className="btn btn-plain btn-big" href={`/quiz/${a.id}/review`}>Review the few I missed</Link>}
        {a.roadmap && <Link className="btn btn-quiet" href={`/r/${a.roadmap}`}>Back to the map</Link>}
      </div>
    </main>
  )
}

function PlacementDone({ a }: { a: Assessment }) {
  const [, go] = useLocation()
  const cache = useQueryClient()
  const { data, error, refetch } = useQuery({ queryKey: ['placement', a.id], queryFn: () => api.placementResult(a.id) })
  const [skip, setSkip] = useState<string[]>([])
  const save = useMutation({ mutationFn: () => api.skip(a.roadmap!, skip, true), onSuccess: (m) => { cache.setQueryData(['roadmap', a.roadmap], m); go(`/r/${a.roadmap}`) } })
  if (error) return <Problem error={error} retry={() => void refetch()} back={`/r/${a.roadmap}`} />
  if (!data) return <main className="page" aria-busy="true" />
  return (
    <main className="page narrow result">
      <Roadie size={150} mood="cheer" />
      <h1>Ready to roll</h1>
      <p className="result-msg">I'll teach you as "{LEVELS.find((l) => l.id === data.level)!.name.toLowerCase()}". {data.summary} You can change this on the map at any time.</p>
      {data.skippable.length > 0 && (
        <fieldset className="skips">
          <legend>You got these right. Skip any you don't need.</legend>
          <p>Each was one question, so keep a stop if you're unsure.</p>
          {data.skippable.map((s) => <label key={s.stopId}><input type="checkbox" checked={skip.includes(s.stopId)} onChange={(e) => setSkip(e.target.checked ? [...skip, s.stopId] : skip.filter((x) => x !== s.stopId))} />{s.title}</label>)}
        </fieldset>
      )}
      {save.error && <Notice>{save.error.message}</Notice>}
      <Button className="btn-big" busy={save.isPending} onClick={() => save.mutate()}>{skip.length ? `Skip ${skip.length} and hit the road` : 'Hit the road'}<ArrowRight size={20} /></Button>
    </main>
  )
}
