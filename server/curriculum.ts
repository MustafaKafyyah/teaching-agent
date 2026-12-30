/**
 * Turns a roadmap.sh drawing (free-floating nodes on a canvas) into an ordered
 * list of stops, each covering a handful of concepts.
 *
 * Most subtopics are not connected to their topic by an edge; they are only
 * drawn near it. So: follow edges first, then grow each group outward to the
 * nearest unassigned neighbour.
 */
import type { Concept, Curriculum, Stop } from '../shared/types.ts'

interface RawNode {
  id: string
  type: string
  position: { x: number; y: number }
  width?: number
  height?: number
  measured?: { width?: number; height?: number }
  style?: { width?: number; height?: number }
  data: { label?: string }
}
export interface RawRoadmap {
  slug: string
  title: { card?: string; page?: string } | string
  description?: { card?: string; page?: string } | string
  nodes: RawNode[]
  edges: { source: string; target: string }[]
}

const MAX_CONCEPTS_PER_STOP = 6

/** Names that mean different things on different roadmaps, so never shared. "slug/name" sets apart just that roadmap's. */
const CONTEXTUAL = new Set([
  'introduction', 'learn the basics', 'basic concepts', 'basic syntax', 'testing', 'security', 'best practices',
  'applications', 'use cases', 'tools', 'model', 'models', 'context', 'examples', 'metrics', 'prediction', 'tuning',
  'data loading', 'data preparation', 'why is it important', 'skills', 'observability', 'authentication', 'streaming',
  'agent', 'planning', 'memory', 'react', 'integration patterns', 'architectural patterns', 'latency', 'rate limits',
  'cost management', 'roles and responsibilities', 'roles responsibilities', 'common vulnerabilities', 'monitoring',
  'document', 'column', 'graph', 'batch', 'hybrid', 'realtime', 'database', 'census', 'segment',
  'logging', 'instructions', 'output', 'input', 'usage examples', 'error handling', 'functional testing',
  'basics', 'advanced topics', 'kubernetes/logs', 'kubernetes/configuration management',
])

/** Different spellings of one idea, so material and progress carry across roadmaps. */
const ALIASES: Record<string, string> = {
  rag: 'rags', agents: 'ai agents', 'what are ai agents': 'ai agents', 'rnn': 'recurrent neural networks', 'cnn': 'convolutional neural network', 'what are rags': 'rags', 'rag vector databases': 'rags',
  'model context protocol mcp': 'mcp', 'model context protocol': 'mcp',
  'what are embeddings': 'embeddings', 'vector databases': 'vector dbs', 'vector database': 'vector dbs',
  'websockets': 'web sockets', 'nosql databases': 'nosql dbs', 'nosql': 'nosql dbs',
  'git github': 'git and github', 'jwt auth': 'jwt', 'postgres': 'postgresql',
  'openapi': 'openapi specs', 'open api specs': 'openapi specs', 'swagger open api': 'openapi specs',
  'rest': 'restful apis', 'rest principles': 'restful apis', 'graphql apis': 'graphql', 'grpc apis': 'grpc', 'soap apis': 'soap',
  'llm fundamentals': 'how llms work', 'multi agent': 'multi agents', 'ci cd': 'ci cd',
  'tools functions': 'function calling', 'tools function calling': 'function calling',
  'deployment models ci cd': 'ci cd', 'ci cd integration': 'ci cd', 'overview of kubernetes': 'kubernetes',
  'learn a programming language': 'programming language', 'pick a language': 'pick a backend language', 'google cloud': 'gcp', 'load balancer': 'load balancing', 'dns': 'dns and how it works', 'tcp ip': 'understand tcp ip',
  'container orchestration': 'containers orchestration', 'ci cd tools': 'ci cd', 'infrastructure as code': 'infrastructure as code iac', 'supervised learning': 'supervised learning',
  'what is supervised learning': 'supervised learning', 'what is unsupervised learning': 'unsupervised learning',
  'what is reinforcement learning': 'reinforcement learning', 'agents usecases': 'agent use cases',
  'what are apis': 'what are apis', 'token based auth': 'token authentication', 'token authentication': 'token authentication',
}

export const normalize = (s: string) =>
  s.toLowerCase().replace(/c\+\+/g, 'cpp').replace(/c#/g, 'csharp').replace(/[^a-z0-9]+/g, ' ').trim()

export function conceptKey(label: string, slug: string, parent: string): string {
  const n = normalize(label)
  if (CONTEXTUAL.has(n) || CONTEXTUAL.has(`${slug}/${n}`)) {
    const p = normalize(parent)
    return (p && p !== n ? `${slug}/${p}/${n}` : `${slug}/${n}`).replace(/ /g, '-')
  }
  return (ALIASES[n] ?? n).replace(/ /g, '-')
}

/**
 * Groups a drawing only joins to their topic with decorative lines. A group with a caption
 * under it gets that caption as its heading. Names that are gone from the drawing are ignored.
 */
const DRAWN_GROUPS: Record<string, { topic: string; caption?: string; members: string[] }[]> = {
  kubernetes: [
    { topic: 'Advanced Topics', members: ['Creating Custom Controllers', 'Custom Schedulers and Extenders', 'Custom Resource Definitions (CRDs)', 'Kubernetes Extensions and APIs'] },
    { topic: 'Advanced Topics', caption: 'Cluster Operations', members: ['Should you manage your own Cluster?', 'Installing the Control Plane', 'Adding and Managing Worker Nodes', 'Multi-Cluster Management'] },
  ],
  devops: [
    { topic: 'Operating System', caption: 'Linux', members: ['Ubuntu / Debian', 'SUSE Linux', 'RHEL / Derivatives'] },
    { topic: 'Operating System', caption: 'Unix', members: ['FreeBSD', 'OpenBSD', 'NetBSD'] },
    { topic: 'What is and how to setup X ?', caption: 'Web Server', members: ['Nginx', 'Caddy', 'Tomcat', 'Apache', 'IIS'] },
    { topic: 'Networking & Protocols', caption: 'Email Protocols', members: ['White / Grey Listing', 'SMTP', 'DMARC', 'IMAP', 'SPF', 'POP3S', 'Domain Keys'] },
    { topic: 'Serverless', members: ['AWS Lambda', 'Cloudflare', 'Azure Functions', 'Vercel', 'Netlify', 'GCP Functions'] },
  ],
}

/** Stretches of road that run against reading order. These topics swap places among themselves. */
const PATH_ORDER: Record<string, string[]> = {
  devops: [
    'Secret Management', 'Infrastructure Monitoring', 'Logs Management',
    'Container Orchestration', 'Observability', 'Artifact Management', 'GitOps',
  ],
}

/** Ideas a drawing only mentions in passing or in its side notes, so its topics would otherwise be a single name each. */
const ALSO_COVERS: Record<string, Record<string, string[]>> = {
  'backend-beginner': {
    'Relational Databases': ['SQL', 'Normalization', 'Migrations', 'Database Indexes'],
    Caching: ['HTTP Caching'],
    'More about Databases': ['Profiling Performance'],
  },
  'devops-beginner': {
    'Operating System': ['Linux Basics', 'Linux File System', 'File Permissions', 'Package Managers', 'Managing Services', 'Bash', 'Pipes and Redirection', 'Text Manipulation', 'Process Monitoring', 'Networking Tools', 'Vim / Nano / Emacs'],
    'Networking & Protocols': ['TCP/IP', 'IP Addresses and Subnets', 'Ports', 'Routing and Gateways', 'DNS', 'SSH'],
    Docker: ['Containers', 'Writing a Dockerfile', 'Docker Networking', 'Docker Volumes', 'Container Security'],
    GitHub: ['Pull Requests', 'GitOps'],
    AWS: ['IAM', 'VPC', 'EC2', 'S3', 'RDS', 'Route53', 'CloudWatch', 'ECS'],
    Terraform: ['Infrastructure as Code'],
    Ansible: ['Configuration Management', 'Ansible Inventory', 'Playbooks and Roles'],
    'GitHub Actions': ['CI/CD'],
    Nginx: ['Reverse Proxy', 'Load Balancing', 'Caching', 'SSL / TLS', 'Rate Limiting'],
  },
}

interface Box { id: string; label: string; x: number; y: number; w: number; h: number; type: string }

const toBox = (n: RawNode): Box => ({
  id: n.id,
  type: n.type,
  label: (n.data.label ?? '').replace(/\s+/g, ' ').trim(),
  x: n.position.x,
  y: n.position.y,
  w: n.measured?.width ?? n.width ?? n.style?.width ?? 200,
  h: n.measured?.height ?? n.height ?? n.style?.height ?? 49,
})

/** Gap between two rectangles; sideways distance costs a little less because branches sit beside their topic. */
function gap(a: Box, b: Box): number {
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w))
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h))
  return Math.hypot(dx * 0.8, dy)
}

const contains = (s: Box, b: Box) => {
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  return cx > s.x && cx < s.x + s.w && cy > s.y && cy < s.y + s.h
}

const ACRONYM_FIXES: [RegExp, string][] = [
  [/Responsiblities|Responsabilities/g, 'Responsibilities'],
  [/Observabiity/g, 'Observability'],
  [/Assitants/g, 'Assistants'],
  [/Tableu/g, 'Tableau'],
  [/\( /g, '('],
  [/Usecases/g, 'Use Cases'],
  [/Trifectz/g, 'Trifecta'],
  [/\bEng\./g, 'Engineering'],
  [/^TL$/, 'Transfer Learning'],
  [/^CLT$/, 'Central Limit Theorem'],
  [/ APi$/, ' API'],
  [/^What is and how to setup X \?$/, 'Proxies and Firewalls'],
  [/^Web Server$/, 'Web Servers'],
  [/^Github$/, 'GitHub'],
  [/^Repo hosting services$/, 'Repo Hosting Services'],
]
const tidy = (s: string) => ACRONYM_FIXES.reduce((acc, [re, to]) => acc.replace(re, to), s).replace(/\s+/g, ' ').trim()

const text = (t: RawRoadmap['title'] | undefined) => (typeof t === 'string' ? t : (t?.card ?? t?.page ?? ''))

/** The AI and Data Scientist drawing lists concepts as comma separated "todo" lines. */
function splitTodo(b: Box): Box[] {
  const parts: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of b.label) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) { parts.push(cur); cur = '' } else cur += ch
  }
  parts.push(cur)
  return parts.map((p) => p.trim()).filter(Boolean).map((label, i) => ({ ...b, id: `${b.id}:${i}`, label }))
}

/** Topics top to bottom; ones drawn on (nearly) the same row read along the row. */
function readingOrder(topics: Box[]): Box[] {
  const rows: Box[][] = []
  for (const t of [...topics].sort((a, b) => a.y - b.y)) {
    const row = rows.at(-1)
    if (row && Math.abs(row[0].y - t.y) < 30) row.push(t)
    else rows.push([t])
  }
  let lastX: number | undefined
  return rows.flatMap((row) => {
    row.sort((a, b) => a.x - b.x)
    // Continue from whichever end of the row the path arrives at.
    if (lastX !== undefined && Math.abs(row.at(-1)!.x - lastX) < Math.abs(row[0].x - lastX)) row.reverse()
    lastX = row.at(-1)!.x
    return row
  })
}

/** Puts the named topics in the given order, using only the places they already hold. */
function inPathOrder(topics: Box[], order: string[]): Box[] {
  const moving = order.map((label) => topics.find((t) => t.label === label)).filter((t) => t !== undefined)
  return topics.map((t) => (order.includes(t.label) ? (moving.shift() ?? t) : t))
}

export function buildCurriculum(raw: RawRoadmap): Curriculum {
  // Both versions of a roadmap mean the same thing by "Testing", so they share even the vague names.
  const pathway = raw.slug.replace(/-beginner$/, '')
  const boxes = raw.nodes.map(toBox)
  const byId = new Map(boxes.map((b) => [b.id, b]))
  const topics = inPathOrder(readingOrder(boxes.filter((b) => b.type === 'topic' && b.label)), PATH_ORDER[raw.slug] ?? [])
  const members = boxes.filter((b) => b.type === 'subtopic' && b.label)
    .concat(boxes.filter((b) => b.type === 'todo' && b.label).flatMap(splitTodo))
  const labels = boxes.filter((b) => b.type === 'label' && b.label)
  const sections = boxes.filter((b) => b.type === 'section')

  const adj = new Map<string, Set<string>>()
  const link = (a: string, b: string) => {
    if (!adj.has(a)) adj.set(a, new Set())
    if (!adj.has(b)) adj.set(b, new Set())
    adj.get(a)!.add(b)
    adj.get(b)!.add(a)
  }
  for (const e of raw.edges) if (byId.has(e.source) && byId.has(e.target)) link(e.source, e.target)

  for (const g of DRAWN_GROUPS[raw.slug] ?? []) {
    const find = (label: string) => boxes.find((b) => b.label === label)
    const topic = find(g.topic)
    const group = g.members.map(find).filter((b) => b !== undefined)
    if (!topic || !group.length) continue
    group.forEach((b) => link(topic.id, b.id))
    const caption = g.caption && find(g.caption)
    const top = Math.min(...group.map((b) => b.y))
    if (caption && caption.y > top) caption.y = top - 1 // Just above the group, but still inside any box drawn around it.
  }
  for (const [label, names] of Object.entries(ALSO_COVERS[raw.slug] ?? {})) {
    const topic = topics.find((t) => t.label === label)
    if (!topic) continue
    names.forEach((name, i) => {
      // Far off the drawing, so nothing really drawn there gets grouped with it.
      const extra: Box = { id: `${topic.id}+${i}`, type: 'subtopic', label: name, x: topic.x + 100_000, y: topic.y + i * 53, w: 200, h: 49 }
      boxes.push(extra)
      members.push(extra)
      byId.set(extra.id, extra)
      link(topic.id, extra.id)
    })
  }

  // 1. Edges: spread outward from every topic at once, never through another topic.
  const owner = new Map<string, string>(topics.map((t) => [t.id, t.id]))
  let frontier = topics.map((t) => t.id)
  while (frontier.length) {
    const next: string[] = []
    for (const id of frontier) {
      const from = byId.get(id)!
      const reach = [...(adj.get(id) ?? [])]
      if (from.type === 'section') reach.push(...members.concat(labels).filter((m) => contains(from, m)).map((m) => m.id))
      for (const to of reach) {
        const type = byId.get(to)?.type
        if (owner.has(to) || !type || !['subtopic', 'label', 'section'].includes(type)) continue
        owner.set(to, owner.get(id)!)
        next.push(to)
      }
    }
    frontier = next
  }

  // 2. Visual groups: nodes stacked together, split wherever a heading label starts a new stack.
  const nodes = [...labels, ...members]
  const sectionOf = new Map(nodes.map((n) => [n.id, sections.find((s) => contains(s, n))?.id]))
  const groupOf = new Map<string, Box[]>(nodes.map((n) => [n.id, [n]]))
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const [a, b] = [nodes[i], nodes[j]]
      const reach = a.type === 'label' || b.type === 'label' ? 34 : 16
      if (sectionOf.get(a.id) !== sectionOf.get(b.id) || gap(a, b) > reach) continue
      const [ga, gb] = [groupOf.get(a.id)!, groupOf.get(b.id)!]
      if (ga === gb) continue
      ga.push(...gb)
      gb.forEach((n) => groupOf.set(n.id, ga))
    }
  }
  const overlapX = (a: Box, b: Box) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0
  const headingOf = new Map<string, Box>()
  for (const m of members) {
    const above = groupOf.get(m.id)!
      .filter((l) => l.type === 'label' && !l.label.startsWith('(') && l.y < m.y && overlapX(l, m))
      .sort((a, b) => b.y - a.y)[0]
    if (above) headingOf.set(m.id, above)
  }
  const midY = (b: Box) => b.y + b.h / 2
  const units = new Map<string, Box[]>()
  for (const m of members) {
    const h = headingOf.get(m.id)
    if (h) units.set(h.id, [...(units.get(h.id) ?? []), m])
  }
  for (const [headingId, unit] of units) {
    const linked = unit.filter((m) => owner.has(m.id))
    const top = Math.min(...unit.map((m) => m.y))
    const bottom = Math.max(...unit.map((m) => m.y + m.h))
    const cost = (t: Box) => {
      const outside = Math.max(0, top - midY(t), midY(t) - bottom)
      const dx = Math.max(0, t.x - (unit[0].x + unit[0].w), unit[0].x - (t.x + t.w))
      return outside + 0.25 * Math.abs(midY(t) - (top + bottom) / 2) + 0.35 * dx
    }
    const nearest = [...topics].sort((a, b) => cost(a) - cost(b))[0]?.id
    for (const m of unit) {
      if (owner.has(m.id)) continue
      const near = [...linked].sort((a, b) => gap(a, m) - gap(b, m))[0]
      const to = owner.get(headingId) ?? (near ? owner.get(near.id) : nearest)
      if (to) owner.set(m.id, to)
    }
  }

  // Whatever has no heading joins the closest group it touches, growing outward from each topic.
  const loose = new Set(members.filter((m) => !owner.has(m.id)))
  const best = new Map<Box, { d: number; owner: string }>()
  const relax = (from: Box) => {
    for (const m of loose) {
      const s = sectionOf.get(m.id)
      const d = gap(from, m) * (s && s === sectionOf.get(from.id) ? 0.3 : 1)
      if (d < (best.get(m)?.d ?? Infinity)) best.set(m, { d, owner: owner.get(from.id)! })
    }
  }
  ;[...topics, ...members.filter((m) => owner.has(m.id) && !headingOf.has(m.id))].forEach(relax)
  while (loose.size && topics.length) {
    const pick = [...loose].reduce((a, b) => (best.get(b)!.d < best.get(a)!.d ? b : a))
    owner.set(pick.id, best.get(pick)!.owner)
    loose.delete(pick)
    relax(pick)
  }

  // 3. Stops: the topic itself first, then each headed group. Small groups merge, large ones split.
  const topicKeys = new Set(topics.map((t) => conceptKey(tidy(t.label), pathway, tidy(t.label))))
  const seen = new Set<string>()
  const stops: Stop[] = []
  for (const topic of topics) {
    const title = tidy(topic.label)
    const groups: { title: string; concepts: Concept[] }[] = [{ title, concepts: [] }]
    const add = (label: string, to: Concept[], parent: string) => {
      const key = conceptKey(label, pathway, parent)
      // A glossary entry that has its own topic later is taught there instead.
      if (seen.has(key) || (label !== title && topicKeys.has(key))) return
      seen.add(key)
      to.push({ key, title: label, context: parent === title ? title : `${title}: ${parent}` })
    }
    add(title, groups[0].concepts, title)
    const mine = members
      .filter((m) => owner.get(m.id) === topic.id && !/^checkpoint\b/i.test(m.label))
      .sort((a, b) => (Math.abs(a.x - b.x) > 150 ? a.x - b.x : a.y - b.y))
    const byHeading = new Map<string, Box[]>()
    for (const m of mine) {
      const h = headingOf.get(m.id)
      byHeading.set(h?.id ?? '', [...(byHeading.get(h?.id ?? '') ?? []), m])
    }
    byHeading.get('')?.forEach((m) => add(tidy(m.label), groups[0].concepts, title))
    byHeading.delete('')
    for (const [id, list] of [...byHeading].sort((a, b) => byId.get(a[0])!.y - byId.get(b[0])!.y)) {
      const heading = tidy(byId.get(id)!.label.replace(/\(.*?\)/g, ''))
      const concepts: Concept[] = []
      list.sort((a, b) => a.y - b.y).forEach((m) => add(tidy(m.label), concepts, heading))
      const last = groups.at(-1)!
      if (!last.concepts.length) groups[groups.length - 1] = { title: heading, concepts }
      else if (last.concepts.length + concepts.length <= MAX_CONCEPTS_PER_STOP && (concepts.length < 3 || last.concepts.length < 2)) {
        last.concepts.push(...concepts)
      } else groups.push({ title: heading, concepts })
    }

    groups.filter((g) => g.concepts.length).forEach((g, gi) => {
      const parts = Math.ceil(g.concepts.length / MAX_CONCEPTS_PER_STOP)
      const size = Math.ceil(g.concepts.length / parts)
      for (let p = 0; p < parts; p++) {
        stops.push({
          id: [topic.id, ...(gi || parts > 1 ? [gi, p] : [])].join('.'),
          title: g.title,
          topic: title,
          part: parts === 1 ? null : { index: p + 1, of: parts },
          concepts: g.concepts.slice(p * size, (p + 1) * size),
        })
      }
    })
  }

  return {
    slug: raw.slug,
    title: text(raw.title).trim() || raw.slug,
    description: text(raw.description).trim(),
    url: `https://roadmap.sh/${raw.slug}`,
    stops,
  }
}
