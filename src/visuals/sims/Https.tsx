import { useMemo, useState, type FormEvent } from 'react'
import { Eye, EyeOff, Lock, Search } from 'lucide-react'
import type { Scene, Step, Trace } from '../../../shared/visual.ts'
import { Button, Notice } from '../../components/ui.tsx'
import { api } from '../../lib/api.ts'
import { Choice, Slider } from '../parts.tsx'
import { SceneView } from '../Scene.tsx'

type Mode = 'tls13' | 'tls12' | 'http' | 'reused'
type Phase = 'DNS' | 'TCP' | 'TLS' | 'Request'
type HttpStep = Step & { phase: Phase }

const you = 'you', dns = 'dns', web = 'web'
const m = (from: string, to: string) => [{ from, to }]
const LOOKUP: HttpStep[] = [
  { phase: 'DNS', moves: m(you, dns), title: 'Where is shop.example?', sealed: false, note: 'Computers find each other by number, so the name has to be looked up first. Ordinary DNS isn\'t encrypted, so the network can see which site you\'re after.', wire: 'shop.example  A?' },
  { phase: 'DNS', moves: m(dns, you), title: '203.0.113.10', sealed: false, note: 'That\'s the server\'s address. Your computer remembers it for a while, so the next visit can skip this.', wire: 'shop.example  A  203.0.113.10  (keep for 300 s)' },
]
const connect = (port: number): HttpStep[] => [
  { phase: 'TCP', moves: m(you, web), title: 'SYN', sealed: false, note: 'TCP opens the connection. Your computer asks to talk and picks a starting number for counting bytes.', wire: `SYN  to port ${port}  seq=1000` },
  { phase: 'TCP', moves: m(web, you), title: 'SYN-ACK', sealed: false, note: 'The server agrees and sends its own starting number. One round trip is now gone, and nothing useful has been sent yet.', wire: 'SYN, ACK  seq=5000  ack=1001' },
  { phase: 'TCP', moves: m(you, web), title: 'ACK', sealed: false, note: 'The connection is open. Your computer doesn\'t wait after this one: the next message leaves right behind it.', wire: 'ACK  seq=1001  ack=5001' },
]
const TLS13: HttpStep[] = [
  { phase: 'TLS', moves: m(you, web), title: 'ClientHello', sealed: false, note: 'Your browser says which ciphers it knows and sends half of a key exchange. The site\'s name is usually still readable here, so that\'s one thing HTTPS doesn\'t hide by itself.', wire: 'versions:   TLS 1.3, TLS 1.2\nciphers:    AES_128_GCM, CHACHA20_POLY1305, ...\nkey share:  x25519  9a 4c 1f ...\nserver:     shop.example' },
  { phase: 'TLS', moves: m(web, you), title: 'ServerHello', sealed: false, note: 'The server picks a cipher and sends its half of the key exchange. Both sides can now work out the same secret, while someone who saw both halves can\'t.', wire: 'version:    TLS 1.3\ncipher:     AES_128_GCM\nkey share:  x25519  e2 07 b8 ...' },
  { phase: 'TLS', moves: m(web, you), title: 'Certificate, Finished', sealed: true, note: 'Already encrypted. The certificate says who this is, and a signature proves the server holds the matching private key.', wire: 'certificate:  shop.example\nissued by:    Example CA\nsignature:    over everything said so far\nfinished' },
  { phase: 'TLS', moves: m(you, you), title: 'Check the certificate', note: 'Right name? Still in date? Signed by someone your computer trusts? If any answer is no, the browser stops and shows a warning. This is what keeps impostors out.' },
  { phase: 'Request', moves: m(you, web), title: 'Finished + GET /cart', sealed: true, note: 'The handshake took one round trip. Your browser confirms it and sends the request in the same breath. The path and your cookie are hidden.', wire: 'GET /cart HTTP/1.1\nHost: shop.example\nCookie: session=8f2c...' },
]
const TLS12: HttpStep[] = [
  { phase: 'TLS', moves: m(you, web), title: 'ClientHello', sealed: false, note: 'Your browser lists the ciphers it knows. In TLS 1.2 it doesn\'t send a key share yet, and that will cost a round trip.', wire: 'version:  TLS 1.2\nciphers:  ECDHE_RSA_AES128_GCM, ...\nserver:   shop.example' },
  { phase: 'TLS', moves: m(web, you), title: 'ServerHello, Certificate', sealed: false, note: 'The server picks a cipher and sends its certificate and key share, all unencrypted. Anyone watching can read which site this is.', wire: 'cipher:       ECDHE_RSA_AES128_GCM\ncertificate:  shop.example\nkey share:    x25519  e2 07 b8 ...  (signed)' },
  { phase: 'TLS', moves: m(you, you), title: 'Check the certificate', note: 'Right name? Still in date? Signed by someone your computer trusts? If any answer is no, the browser stops and shows a warning.' },
  { phase: 'TLS', moves: m(you, web), title: 'Key share, Finished', sealed: false, note: 'Now your browser sends its half. Both sides can work out the secret and switch to encryption. Only the closing "Finished" is encrypted.', wire: 'key share:  x25519  9a 4c 1f ...\nchange to encrypted\nfinished    (encrypted)' },
  { phase: 'TLS', moves: m(web, you), title: 'Finished', sealed: true, note: 'The server confirms. That\'s two round trips for the handshake, where TLS 1.3 needs one.', wire: 'finished' },
  { phase: 'Request', moves: m(you, web), title: 'GET /cart', sealed: true, note: 'At last, the thing you wanted. The path and your cookie are hidden from the network.', wire: 'GET /cart HTTP/1.1\nHost: shop.example\nCookie: session=8f2c...' },
]
const reply = (sealed: boolean, note: string): HttpStep => ({
  phase: 'Request', moves: m(web, you), title: '200 OK, your cart', sealed, note, wire: 'HTTP/1.1 200 OK\nContent-Type: text/html\n\n<h1>Your cart</h1> 1 x desk lamp',
})
const STEPS: Record<Mode, HttpStep[]> = {
  tls13: [...LOOKUP, ...connect(443), ...TLS13, reply(true, 'The page comes back the same way. The network still knows which server you talked to, when, and roughly how much, but not what was said.')],
  tls12: [...LOOKUP, ...connect(443), ...TLS12, reply(true, 'The page comes back encrypted. TLS 1.2 is still safe when it\'s set up well; it\'s mainly slower to start.')],
  http: [
    ...LOOKUP, ...connect(80),
    { phase: 'Request', moves: m(you, web), title: 'GET /cart', sealed: false, note: 'With plain HTTP the request goes out as readable text, cookie included. Anyone on the same network could copy that cookie and be you.', wire: 'GET /cart HTTP/1.1\nHost: shop.example\nCookie: session=8f2c...' },
    reply(false, 'The answer is readable too, and someone in the middle could change it on the way. Nothing checked that this was really the shop.'),
  ],
  reused: [
    { phase: 'Request', moves: m(you, web), title: 'GET /cart', sealed: true, note: 'The connection from a moment ago is still open and the keys still work. So there\'s no lookup and no handshake: this is why the second click feels faster.', wire: 'GET /cart HTTP/1.1\nHost: shop.example\nCookie: session=8f2c...' },
    reply(true, 'One round trip in all. Everything on the slower routes was paid for once, by the first request.'),
  ],
}
const PARTS: Scene['parts'] = [{ id: you, label: 'Your browser', icon: 'laptop' }, { id: dns, label: 'DNS resolver', icon: 'search' }, { id: web, label: 'shop.example', icon: 'server' }]
const DNS_MS = 20, THINK_MS = 30

export function Https({ start = 'tls13' }: { start?: Mode }) {
  const [mode, setMode] = useState<Mode>(start)
  const [snoop, setSnoop] = useState(false)
  const [rtt, setRtt] = useState(80)
  const [at, setAt] = useState(0)
  const steps = STEPS[mode]
  const scene = useMemo<Scene>(() => ({ kind: 'sequence', title: '', parts: PARTS, links: [], steps }), [steps])
  const has = (p: Phase) => steps.some((s) => s.phase === p)
  const phases = [
    has('DNS') && { name: 'DNS', ms: DNS_MS, what: 'Ask a nearby resolver' },
    has('TCP') && { name: 'TCP', ms: rtt, what: '1 round trip' },
    has('TLS') && { name: 'TLS', ms: rtt * (mode === 'tls12' ? 2 : 1), what: mode === 'tls12' ? '2 round trips' : '1 round trip' },
    { name: 'Request', ms: rtt + THINK_MS, what: `1 round trip, plus ${THINK_MS} ms of work on the server` },
  ].filter((p) => !!p)
  return (
    <>
      <Choice label="Kind of request" value={mode} onChange={(v) => { setMode(v); setAt(0) }}
        options={[['tls13', 'HTTPS, first visit'], ['tls12', 'Older TLS 1.2'], ['http', 'Plain HTTP'], ['reused', 'Second request']]} />
      <SceneView key={mode} scene={scene} snoop={snoop} onStep={setAt}>
        <button type="button" className="snoop" aria-pressed={snoop} onClick={() => setSnoop(!snoop)}>
          {snoop ? <Eye size={18} /> : <EyeOff size={18} />}{snoop ? 'You\'re seeing what the network sees' : 'See what the network sees'}
        </button>
      </SceneView>
      <section className="timing">
        <h3>Where the time goes</h3>
        <Slider label="Round trip to the server" value={rtt} show={`${rtt} ms`} min={10} max={300} step={10} onChange={setRtt} />
        <Waterfall phases={phases} sum="Until the page starts to arrive" now={steps[at]?.phase} />
      </section>
      <RealSite />
    </>
  )
}

const ms = (v: number) => `${v < 10 && v % 1 ? v.toFixed(1) : Math.round(v)} ms`

function Waterfall({ phases, sum, now }: { phases: { name: string; ms: number; what: string }[]; sum: string; now?: string }) {
  const total = phases.reduce((n, p) => n + p.ms, 0) || 1
  let before = 0
  return (
    <>
      <ol className="falls">
        {phases.map((p) => {
          const left = (before / total) * 100
          before += p.ms
          return (
            <li key={p.name} className={p.name === now ? 'on' : ''}>
              <strong>{p.name}</strong>
              <span className="fall"><i style={{ left: `${left}%`, width: `max(4px, ${(p.ms / total) * 100}%)` }} /></span>
              <output>{ms(p.ms)}</output>
              <small>{p.what}</small>
            </li>
          )
        })}
      </ol>
      <p className="total">{sum}: <strong>{ms(total)}</strong></p>
    </>
  )
}

const day = (iso: string) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })

function RealSite() {
  const [site, setSite] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [t, setT] = useState<Trace | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!site.trim() || busy) return
    setBusy(true)
    setError(null)
    try { setT(await api.trace(site.trim())) } catch (err) { setT(null); setError((err as Error).message) } finally { setBusy(false) }
  }
  return (
    <section className="real">
      <h3>Try a real website</h3>
      <p>Your computer makes one real request to the site's home page and times every part of it.</p>
      <form onSubmit={(e) => void submit(e)}>
        <input value={site} onChange={(e) => setSite(e.target.value)} placeholder="example.com" aria-label="Website address" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        <Button type="submit" busy={busy} disabled={!site.trim()}>{!busy && <Search size={18} />}Trace it</Button>
      </form>
      <div aria-live="polite">
        {error && <Notice>{error}</Notice>}
        {t && (
          <div className="traced">
            <h4><Lock size={18} />{t.host} <span>{t.address}</span></h4>
            <Waterfall phases={t.phases} sum="Everything together" />
            <dl>
              <dt>Handshake</dt><dd>{t.tls.version}, {t.tls.cipher}{t.tls.keyExchange && `, keys agreed with ${t.tls.keyExchange}`}</dd>
              <dt>Certificate</dt><dd>For {t.certificate.name}, valid {day(t.certificate.from)} to {day(t.certificate.to)}</dd>
              <dt>Trusted because</dt><dd><ol className="chain">{t.certificate.chain.map((c) => <li key={c}>{c}</li>)}</ol></dd>
              <dt>Answer</dt><dd>{t.response.status} {t.response.text}{t.response.status >= 300 && t.response.status < 400 && '. The site sends you to another address, which Roadie doesn\'t follow.'}</dd>
            </dl>
            {t.response.headers.length > 0 && <pre>{t.response.headers.map(([k, v]) => `${k}: ${v}`).join('\n')}</pre>}
            <p className="fine">Roadie asks with HTTP/1.1 to keep this readable. Your browser would probably use HTTP/2 or HTTP/3 here.</p>
          </div>
        )}
      </div>
    </section>
  )
}
