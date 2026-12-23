import { useEffect, useRef, useState } from 'react'

interface Recognition extends EventTarget {
  continuous: boolean; interimResults: boolean; lang: string
  start(): void; stop(): void; abort(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
const Engine = (globalThis as unknown as Record<string, (new () => Recognition) | undefined>)
const SpeechRecognition = Engine.SpeechRecognition ?? Engine.webkitSpeechRecognition

const PROBLEMS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it from the address bar, or type your answer.',
  'service-not-allowed': "This browser won't allow speech recognition. Type your answer instead.",
  'audio-capture': 'No microphone was found. Plug one in, or type your answer.',
  network: "Speech recognition couldn't connect. Try again, or type your answer.",
  'language-not-supported': "This browser can't transcribe your language. Type your answer instead.",
}

/** Live transcription. New speech is added to whatever text is already there. */
export function useSpeech(text: string, setText: (t: string) => void) {
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const engine = useRef<Recognition | null>(null)
  const latest = useRef(text)
  latest.current = text
  const wanted = useRef(false)

  const stop = () => {
    wanted.current = false
    engine.current?.stop()
  }
  const start = () => {
    if (!SpeechRecognition) return
    const r = new SpeechRecognition()
    r.continuous = true
    r.interimResults = true
    r.lang = navigator.language || 'en-US'
    r.onresult = (e) => {
      let live = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const said = e.results[i][0].transcript.trim()
        if (e.results[i].isFinal) {
          latest.current = `${latest.current.trimEnd()} ${said}`.trim()
          setText(latest.current)
        } else live += ` ${said}`
      }
      setInterim(live.trim())
    }
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return
      wanted.current = false
      setProblem(PROBLEMS[e.error] ?? "Speech recognition stopped. Try again, or type your answer.")
    }
    r.onend = () => {
      setInterim('')
      // Browsers stop listening after a pause; keep going until the learner says so.
      if (wanted.current) try { r.start(); return } catch { /* fall through */ }
      setListening(false)
    }
    engine.current = r
    wanted.current = true
    setProblem(null)
    try { r.start(); setListening(true) } catch { setProblem("The microphone couldn't start. Try again, or type your answer.") }
  }
  useEffect(() => () => { wanted.current = false; engine.current?.abort() }, [])
  return { supported: !!SpeechRecognition, listening, interim, problem, start, stop }
}
