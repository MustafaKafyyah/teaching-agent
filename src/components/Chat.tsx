import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { SendHorizontal, Square, Trash2, X } from 'lucide-react'
import type { ChatMessage } from '../../shared/types.ts'
import { api, sendChat } from '../lib/api.ts'
import { Roadie } from './Roadie.tsx'
import { Markdown, Notice } from './ui.tsx'

const STARTERS = ['Explain that more simply', 'Give me a real-world example', 'Why does this matter?', 'Go deeper on this']

export function Chat({ slug, stopId, reading, onClose }: { slug: string; stopId: string; reading: string | null; onClose: () => void }) {
  const key = ['chat', slug, stopId]
  const cache = useQueryClient()
  const { data: messages = [] } = useQuery({ queryKey: key, queryFn: () => api.chat(slug, stopId) })
  const [draft, setDraft] = useState('')
  const [reply, setReply] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)
  const log = useRef<HTMLDivElement>(null)

  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }) }, [messages, reply])
  useEffect(() => () => abort.current?.abort(), [])

  const send = async (text: string) => {
    if (!text.trim() || reply !== null) return
    const put = (m: ChatMessage[]) => cache.setQueryData(key, m)
    const asked: ChatMessage[] = [...messages, { role: 'user', content: text.trim() }]
    const control = (abort.current = new AbortController())
    let full = ''
    setDraft('')
    setError(null)
    setReply('')
    put(asked)
    try {
      await sendChat(slug, stopId, text.trim(), reading, (t) => { full += t; setReply(full) }, control.signal)
      put([...asked, { role: 'assistant', content: full }])
    } catch (e) {
      if (control.signal.aborted) put(full ? [...asked, { role: 'assistant', content: full }] : asked)
      else { put(messages); setDraft(text); setError((e as Error).message) }
    } finally {
      setReply(null)
    }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); void send(draft) }

  return (
    <section className="chat" aria-label="Chat with Roadie">
      <header>
        <Roadie size={44} mood={reply === '' ? 'thinking' : 'happy'} />
        <h2>Ask Roadie</h2>
        {messages.length > 0 && reply === null && (
          <button type="button" className="icon-btn" aria-label="Clear this chat" title="Clear this chat"
            onClick={() => void api.clearChat(slug, stopId).then((m) => cache.setQueryData(key, m)).catch((e: Error) => setError(e.message))}><Trash2 size={18} /></button>
        )}
        <button type="button" className="icon-btn chat-close" aria-label="Close chat" onClick={onClose}><X size={20} /></button>
      </header>
      <div className="chat-log" ref={log} aria-live="polite" aria-busy={reply !== null}>
        {messages.length === 0 && reply === null && (
          <div className="chat-empty">
            <p>Stuck, curious, or want more detail? Ask anything about this topic.</p>
            {STARTERS.map((s) => <button key={s} type="button" className="chip" onClick={() => void send(s)}>{s}</button>)}
          </div>
        )}
        {messages.map((m, i) => <div key={i} className={`bubble ${m.role}`}>{m.role === 'user' ? m.content : <Markdown>{m.content}</Markdown>}</div>)}
        {reply !== null && <div className="bubble assistant">{reply ? <Markdown>{reply}</Markdown> : <span className="dots" role="status" aria-label="Roadie is thinking"><i /><i /><i /></span>}</div>}
        {error && <Notice>{error}</Notice>}
      </div>
      <form onSubmit={submit}>
        <textarea rows={2} value={draft} placeholder="Ask a question" aria-label="Your question" onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e) }} />
        {reply === null
          ? <button type="submit" className="send" aria-label="Send" disabled={!draft.trim()}><SendHorizontal size={20} /></button>
          : <button type="button" className="send" aria-label="Stop the reply" onClick={() => abort.current?.abort()}><Square size={18} /></button>}
      </form>
    </section>
  )
}
