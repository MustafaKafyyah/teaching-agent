import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { Notice, Problem } from '../components/ui.tsx'
import { api } from '../lib/api.ts'

const ABOUT: Record<string, [string, string]> = {
  'claude-sonnet-5-6': ['Sonnet 5.6', 'Quick and capable. The usual choice.'],
  'claude-opus-5-6': ['Opus 5.6', 'The strongest teacher and grader. Slower, and costs more to run.'],
  'claude-haiku-5-5': ['Haiku 5.5', 'The cheapest to run. Explanations and grading are simpler.'],
}

export function SettingsPage() {
  const cache = useQueryClient()
  const { data, error, refetch } = useQuery({ queryKey: ['settings'], queryFn: api.settings })
  const save = useMutation({ mutationFn: api.saveSettings, onSuccess: () => cache.invalidateQueries({ queryKey: ['settings'] }) })
  if (error) return <Problem error={error} retry={() => void refetch()} back="/" />
  if (!data) return <main className="page" aria-busy="true" />
  return (
    <main className="page narrow">
      <h1>Settings</h1>
      <h2 id="model">Who's teaching</h2>
      <p>Roadie runs on Claude, through {data.usesApiKey ? 'your own API key' : 'the Claude Code sign-in on this computer'}. Lessons already written stay as they are.</p>
      <div className="options" role="radiogroup" aria-labelledby="model">
        {data.models.map((m) => {
          const [name, note] = ABOUT[m] ?? [m, '']
          return (
            <button key={m} type="button" role="radio" aria-checked={data.model === m} className={`option ${data.model === m ? 'on' : ''}`} disabled={save.isPending} onClick={() => save.mutate({ model: m })}>
              <span className="option-mark">{data.model === m && <Check size={18} />}</span><span><strong>{name}</strong> {note}</span>
            </button>
          )
        })}
      </div>
      {save.error && <Notice>{save.error.message}</Notice>}
    </main>
  )
}
