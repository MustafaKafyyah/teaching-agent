import { useEffect } from 'react'
import { Play, Settings as Gear } from 'lucide-react'
import { Link, Route, Switch, useLocation } from 'wouter'
import { HomePage } from './pages/Home.tsx'
import { LessonPage } from './pages/Lesson.tsx'
import { ProjectPage } from './pages/Project.tsx'
import { QuizPage, SpacedPage, TestPage } from './pages/Quiz.tsx'
import { ReviewPage } from './pages/Review.tsx'
import { RoadmapPage } from './pages/Roadmap.tsx'
import { SeePage, SeeOnePage } from './pages/See.tsx'
import { SettingsPage } from './pages/Settings.tsx'
import { Problem } from './components/ui.tsx'

/** Lessons and quizzes bring their own slim header so nothing competes with the task. */
const FOCUSED = /^\/(quiz|spaced|r\/[^/]+\/(s|t|p))/

export function App() {
  const [path] = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [path])
  return (
    <>
      {!FOCUSED.test(path) && (
        <header className="topbar">
          <Link href="/" className="wordmark">Roadie</Link>
          <Link href="/see" className="see-link"><Play size={18} />See how things work</Link>
          <Link href="/settings" className="icon-btn" aria-label="Settings"><Gear size={22} /></Link>
        </header>
      )}
      <Switch>
        <Route path="/"><HomePage /></Route>
        <Route path="/settings"><SettingsPage /></Route>
        <Route path="/see"><SeePage /></Route>
        <Route path="/see/:id">{(p) => <SeeOnePage key={p.id} id={p.id} />}</Route>
        <Route path="/spaced"><SpacedPage /></Route>
        <Route path="/quiz/:id/review">{(p) => <ReviewPage key={p.id} id={p.id} />}</Route>
        <Route path="/quiz/:id">{(p) => <QuizPage key={p.id} id={p.id} />}</Route>
        <Route path="/r/:slug/s/:stop">{(p) => <LessonPage key={p.stop} slug={p.slug} stopId={decodeURIComponent(p.stop)} />}</Route>
        <Route path="/r/:slug/t/:stop">{(p) => <TestPage key={p.stop} slug={p.slug} stopId={decodeURIComponent(p.stop)} />}</Route>
        <Route path="/r/:slug/p/:slot">{(p) => <ProjectPage key={p.slot} slug={p.slug} slot={p.slot} />}</Route>
        <Route path="/r/:slug">{(p) => <RoadmapPage key={p.slug} slug={p.slug} />}</Route>
        <Route><Problem error={new Error("There's no page at this address.")} back="/" /></Route>
      </Switch>
    </>
  )
}
