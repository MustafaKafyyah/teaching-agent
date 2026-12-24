/** Makes one real HTTPS request and times each part, so the learner can see an actual handshake. */
import { lookup } from 'node:dns/promises'
import type { IncomingMessage } from 'node:http'
import { request } from 'node:https'
import { BlockList, connect, isIP, isIPv4, type Socket } from 'node:net'
import { performance } from 'node:perf_hooks'
import { connect as secure, type DetailedPeerCertificate, type TLSSocket } from 'node:tls'
import type { Trace } from '../shared/visual.ts'
import { HttpError } from './errors.ts'

const TIMEOUT = 10_000
const MAX_BYTES = 256 * 1024

/** This server must never be a way into the learner's own network, so only public addresses are contacted. */
const internal = new BlockList()
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) internal.addSubnet(net, bits, 'ipv4')
const globalV6 = new BlockList()
globalV6.addSubnet('2000::', 3, 'ipv6')
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) internal.addSubnet(net, bits, 'ipv6')
export const isPublic = (ip: string) => isIPv4(ip) ? !internal.check(ip, 'ipv4') : isIP(ip) === 6 && globalV6.check(ip, 'ipv6') && !internal.check(ip, 'ipv6')

/** 'https://Example.com/page' or 'example.com' to a bare host name. */
export function hostOf(site: string): string {
  let url: URL
  try { url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(site) ? site : `https://${site}`) } catch { throw new HttpError(400, "That doesn't look like a website address. Try something like example.com.") }
  if (!/^https?:$/.test(url.protocol) || (url.port && url.port !== '443')) throw new HttpError(400, 'Only ordinary websites work here, like example.com.')
  const host = url.hostname.replace(/\.$/, '')
  if (!/^[a-z\d-]+(\.[a-z\d-]+)+$/.test(host) || isIP(host)) throw new HttpError(400, 'Type a website name with a dot in it, like example.com.')
  return host
}

const explain = (e: NodeJS.ErrnoException, host: string): HttpError => {
  switch (e.code) {
    case 'ENOTFOUND': case 'ENODATA': case 'EAI_AGAIN': return new HttpError(502, `DNS has no address for ${host}. Check the spelling and your connection.`)
    case 'ECONNREFUSED': return new HttpError(502, `${host} exists, but nothing there answers on the HTTPS port.`)
    case 'CERT_HAS_EXPIRED': return new HttpError(502, `The handshake was stopped: the certificate of ${host} has expired. A browser would show a warning here.`)
    case 'ERR_TLS_CERT_ALTNAME_INVALID': return new HttpError(502, `The handshake was stopped: the certificate belongs to another name, not ${host}. This check is what catches impostors.`)
    case 'DEPTH_ZERO_SELF_SIGNED_CERT': case 'SELF_SIGNED_CERT_IN_CHAIN': case 'UNABLE_TO_VERIFY_LEAF_SIGNATURE': case 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY':
      return new HttpError(502, `The handshake was stopped: nobody your computer trusts has signed the certificate of ${host}. A company network or antivirus that inspects traffic can cause this too.`)
    case 'ETIMEDOUT': return new HttpError(504, `${host} took longer than ${TIMEOUT / 1000} seconds, so Roadie gave up.`)
    default: return new HttpError(502, `Couldn't finish the request to ${host} (${e.code ?? e.message}).`)
  }
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
const SHOWN = ['content-type', 'content-encoding', 'cache-control', 'location', 'server', 'strict-transport-security', 'content-security-policy', 'set-cookie']

export async function trace(site: string): Promise<Trace> {
  const host = hostOf(site)
  let socket: Socket | undefined
  let tls: TLSSocket | undefined
  let timer: NodeJS.Timeout | undefined
  const marks = [performance.now()]
  const mark = () => marks.push(performance.now())
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })), TIMEOUT) })

  const run = async (): Promise<Trace> => {
    const found = await lookup(host, { all: true, verbatim: true })
    mark()
    // Older home networks often have no working IPv6, so prefer IPv4 when there's a choice.
    const address = found.filter((a) => isPublic(a.address)).sort((a, b) => a.family - b.family)[0]?.address
    if (!address) throw new HttpError(400, `${host} points to a private address, so Roadie won't contact it.`)

    // Connect to the address that was checked, not to the name again.
    await new Promise<void>((ok, no) => { socket = connect({ host: address, port: 443 }, ok).on('error', no) })
    mark()
    await new Promise<void>((ok, no) => { tls = secure({ socket, servername: host, ALPNProtocols: ['http/1.1'] }, ok).on('error', no) })
    mark()
    const line = tls!
    const cert = line.getPeerCertificate(true)
    const key = line.getEphemeralKeyInfo() as { name?: string; type?: string } | null

    const res = await new Promise<IncomingMessage>((ok, no) => {
      request({ host, path: '/', method: 'GET', agent: false, createConnection: () => line, headers: { accept: 'text/html', connection: 'close' } }, ok).on('error', no).end()
    })
    mark()
    let bytes = 0
    for await (const piece of res) if ((bytes += (piece as Buffer).length) >= MAX_BYTES) break
    mark()

    const chain: string[] = []
    for (let c: DetailedPeerCertificate | undefined = cert; c && !chain.includes(first(c.subject?.CN) || first(c.subject?.O)); c = c.issuerCertificate) {
      chain.push(first(c.subject?.CN) || first(c.subject?.O))
      if (c.issuerCertificate === c) break
    }
    const took = (i: number) => Math.max(0, Math.round((marks[i + 1] - marks[i]) * 10) / 10)
    const kb = (bytes / 1024).toFixed(bytes < 10_240 ? 1 : 0)
    return {
      host, address,
      phases: [
        { name: 'DNS', ms: took(0), what: 'Turned the name into an address. Near zero means your computer already knew it.' },
        { name: 'TCP', ms: took(1), what: 'SYN, SYN-ACK, ACK. This is about one round trip, so it tells you how far away the server is.' },
        { name: 'TLS', ms: took(2), what: 'Agreed on keys and checked the certificate.' },
        { name: 'Waiting', ms: took(3), what: 'The request travelled there, the server worked on it, and the first byte came back.' },
        { name: 'Download', ms: took(4), what: bytes >= MAX_BYTES ? `Roadie stopped after the first ${kb} KB.` : `The rest of the response, ${kb} KB.` },
      ],
      tls: { version: (line.getProtocol() ?? 'unknown').replace('TLSv', 'TLS '), cipher: line.getCipher().name, keyExchange: key?.name ?? key?.type ?? null },
      certificate: {
        name: first(cert.subject?.CN) || host, issuer: [first(cert.issuer?.O), first(cert.issuer?.CN)].filter(Boolean).join(', '),
        from: new Date(cert.valid_from).toISOString(), to: new Date(cert.valid_to).toISOString(), chain,
      },
      response: {
        status: res.statusCode ?? 0, text: res.statusMessage ?? '',
        headers: SHOWN.flatMap((h): [string, string][] => {
          const v = first(res.headers[h])
          // Which cookies a site sets is interesting; their values are nobody's business.
          return v ? [[h, h === 'set-cookie' ? v.replace(/=[^;]*/, '=...').slice(0, 160) : v.slice(0, 160)]] : []
        }),
      },
    }
  }

  const work = run()
  work.catch(() => {}) // if the time limit wins, the aborted request must not crash the server
  try {
    return await Promise.race([work, late])
  } catch (e) {
    throw e instanceof HttpError ? e : explain(e as NodeJS.ErrnoException, host)
  } finally {
    clearTimeout(timer)
    tls?.destroy()
    socket?.destroy()
  }
}
