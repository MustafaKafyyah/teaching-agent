/**
 * The only file that talks to Claude.
 *
 * It runs through the Agent SDK, which uses the Claude Code login on this
 * machine, or ANTHROPIC_API_KEY when one is set. A Claude subscription login is
 * for the subscriber's own use: before hosting this for other people, set an
 * API key (or replace the two functions below).
 */
import { tmpdir } from 'node:os'
import { query, type Options, type SDKMessage } from '@anthropic-ai/claude-agent-sdk'
import { z } from 'zod'
import { HttpError } from './errors.ts'

export const MODELS = ['claude-sonnet-5-6', 'claude-opus-5-6', 'claude-haiku-5-5'] as const
export const DEFAULT_MODEL = process.env.TUTOR_MODEL ?? MODELS[0]

const EFFORT = 'low'
/** Which credential the tutor uses. Only ever the kind: the key itself never leaves the server. */
export const usesApiKey = () => !!process.env.ANTHROPIC_API_KEY
interface Ask { model: string; system: string; prompt: string; signal?: AbortSignal }

// Each call starts a small Claude process, so keep the number running at once modest.
const MAX_RUNNING = 4
let running = 0
const waiting: (() => void)[] = []
async function slot() {
  if (running >= MAX_RUNNING) await new Promise<void>((r) => waiting.push(r))
  else running++
  let released = false
  return () => {
    if (released) return
    released = true
    const next = waiting.shift()
    if (next) next()
    else running--
  }
}

function options(ask: Ask, extra: Options = {}): Options {
  const abortController = new AbortController()
  if (ask.signal?.aborted) abortController.abort()
  ask.signal?.addEventListener('abort', () => abortController.abort(), { once: true })
  return {
    model: ask.model,
    effort: EFFORT,
    systemPrompt: ask.system,
    // A plain teacher: no tools, no project settings, no saved sessions.
    tools: [],
    settingSources: [],
    mcpServers: {},
    strictMcpConfig: true,
    persistSession: false,
    cwd: tmpdir(),
    abortController,
    ...extra,
  }
}

/** Notices sign-in and usage-limit problems as they stream past, so they can be explained properly. */
function problemIn(m: SDKMessage): HttpError | null {
  if (m.type === 'rate_limit_event' && m.rate_limit_info.status === 'rejected' && !m.rate_limit_info.isUsingOverage) {
    const at = m.rate_limit_info.resetsAt
    const when = at ? ` It resets ${new Date(at * 1000).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.` : ''
    return new HttpError(429, `You've reached your Claude plan's usage limit.${when} Lessons you've already opened still work.`)
  }
  if (m.type !== 'assistant' || !m.error) return null
  switch (m.error) {
    case 'authentication_failed':
    case 'oauth_org_not_allowed':
      return new HttpError(503, usesApiKey()
        ? 'Claude rejected your API key. Check ANTHROPIC_API_KEY in your .env file, then restart the app.'
        : 'Claude is not signed in on this computer. See AI_SETUP.md to connect your own account, then try again.')
    case 'billing_error':
    case 'account_on_hold':
    case 'verification_required':
      return new HttpError(503, usesApiKey()
        ? 'Your Claude API account needs attention, most likely more credit. Check billing at platform.claude.com.'
        : 'Your Claude account needs attention. Run `claude` in a terminal to see what it needs.')
    case 'rate_limit':
      return new HttpError(429, "You've reached a Claude usage limit. Wait a little, then try again.")
    case 'model_not_found':
      return new HttpError(503, "Your Claude plan can't use the selected model. Choose another one in Settings.")
    case 'overloaded':
    case 'server_error':
      return new HttpError(503, 'Claude is busy right now. Try again in a moment.')
    default:
      return null
  }
}

const vague = () => new HttpError(502, "Claude didn't return a usable answer. Try again.")

/** One structured answer, checked against a schema. */
export async function generate<S extends z.ZodType>(schema: S, ask: Ask): Promise<z.infer<S>> {
  const release = await slot()
  let problem: HttpError | null = null
  try {
    const jsonSchema = z.toJSONSchema(schema, { target: 'draft-7' }) as Record<string, unknown>
    for await (const m of query({ prompt: ask.prompt, options: options(ask, { outputFormat: { type: 'json_schema', schema: jsonSchema } }) })) {
      problem = problemIn(m) ?? problem
      if (m.type !== 'result') continue
      if (m.subtype === 'success' && !m.is_error && m.structured_output) {
        const parsed = schema.safeParse(m.structured_output)
        if (parsed.success) return parsed.data
      }
      throw problem ?? vague()
    }
    throw problem ?? vague()
  } catch (e) {
    if (e instanceof HttpError) throw e
    console.error('[ai]', e)
    throw problem ?? vague()
  } finally {
    release()
  }
}

/** Plain text, piece by piece. */
export async function* stream(ask: Ask): AsyncGenerator<string> {
  const release = await slot()
  let problem: HttpError | null = null
  let sent = false
  try {
    for await (const m of query({ prompt: ask.prompt, options: options(ask, { includePartialMessages: true }) })) {
      problem = problemIn(m) ?? problem
      if (m.type === 'stream_event' && m.event.type === 'content_block_delta' && m.event.delta.type === 'text_delta') {
        sent = true
        yield m.event.delta.text
      }
      if (m.type === 'result' && (m.subtype !== 'success' || m.is_error || !sent)) throw problem ?? vague()
    }
  } catch (e) {
    if (ask.signal?.aborted) return
    if (e instanceof HttpError) throw e
    console.error('[ai]', e)
    throw problem ?? vague()
  } finally {
    release()
  }
}
