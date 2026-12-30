import { describe, expect, it } from 'vitest'
import { buildCurriculum, conceptKey } from '../server/curriculum.ts'

const node = (id: string, type: string, label: string, x: number, y: number, h = 49, w = 200) =>
  ({ id, type, position: { x, y }, width: w, height: h, data: { label } })
const build = (nodes: ReturnType<typeof node>[], edges: [string, string][] = []) =>
  buildCurriculum({ slug: 's', title: 'S', nodes, edges: edges.map(([source, target]) => ({ source, target })) })
const outline = (c: ReturnType<typeof build>) => c.stops.map((s) => `${s.title}: ${s.concepts.map((k) => k.title).join(', ')}`)

describe('buildCurriculum', () => {
  it('orders topics down the page and attaches nearby subtopics', () => {
    expect(outline(build([
      node('b', 'topic', 'Second', 0, 600), node('a', 'topic', 'First', 0, 0),
      node('a1', 'subtopic', 'One', 300, 0), node('a2', 'subtopic', 'Two', 300, 53), node('b1', 'subtopic', 'Three', 300, 600),
    ]))).toEqual(['First: First, One, Two', 'Second: Second, Three'])
  })

  it('trusts a drawn line over distance', () => {
    expect(outline(build([
      node('a', 'topic', 'First', 0, 0), node('b', 'topic', 'Second', 0, 600), node('x', 'subtopic', 'Far', 300, 0),
    ], [['b', 'x']]))).toEqual(['First: First', 'Second: Second, Far'])
  })

  it('gives a headed group its own stop, and splits long ones', () => {
    const list = Array.from({ length: 8 }, (_, i) => node(`n${i}`, 'subtopic', `T${i}`, 300, 60 + i * 53))
    const c = build([node('a', 'topic', 'Topic', 0, 200), node('x', 'subtopic', 'Near', -220, 200), node('h', 'label', 'Tools', 300, 20, 30), ...list])
    expect(c.stops.map((s) => [s.title, s.part?.index ?? null, s.concepts.length])).toEqual([['Topic', null, 2], ['Tools', 1, 4], ['Tools', 2, 4]])
    expect(new Set(c.stops.map((s) => s.id)).size).toBe(3)
  })

  it('splits comma lists but not inside brackets, and leaves out checkpoints', () => {
    expect(outline(build([
      node('a', 'topic', 'ML', 0, 0), node('t', 'todo', 'Classic (Sup., Unsup.), Deep', 0, 53), node('c', 'subtopic', 'Checkpoint - Apps', 0, 106),
    ]))).toEqual(['ML: ML, Classic (Sup., Unsup.), Deep'])
  })

  it('joins groups the Kubernetes drawing only links with decorative lines', () => {
    const nodes = [
      node('s', 'topic', 'Scheduling', -224, 1132), node('b', 'subtopic', 'Basics', -284, 1224, 49, 275),
      node('u', 'subtopic', 'Taints and Tolerations', -284, 1277, 49, 275), node('t', 'subtopic', 'Topology Spread Constraints', -284, 1330, 49, 275),
      node('p', 'subtopic', 'Evictions', -128, 1383, 49, 120), node('a', 'topic', 'Advanced Topics', -288, 1784),
      node('c', 'subtopic', 'Creating Custom Controllers', -364, 1471, 49, 336), node('d', 'subtopic', 'Kubernetes Extensions and APIs', -364, 1524, 49, 336),
      node('m', 'subtopic', 'Installing the Control Plane', -15, 1470, 49, 336), node('n', 'subtopic', 'Multi-Cluster Management', -15, 1629, 49, 336),
      node('l', 'label', 'Cluster Operations', -13, 1700, 38, 161), node('w', 'subtopic', 'Adding and Managing Worker Nodes', -15, 1576, 49, 336),
    ]
    expect(outline(buildCurriculum({ slug: 'kubernetes', title: 'K', nodes, edges: [{ source: 's', target: 'b' }] }))).toEqual([
      'Scheduling: Scheduling, Basics, Taints and Tolerations, Topology Spread Constraints, Evictions',
      'Advanced Topics: Advanced Topics, Creating Custom Controllers, Kubernetes Extensions and APIs',
      'Cluster Operations: Installing the Control Plane, Adding and Managing Worker Nodes, Multi-Cluster Management',
    ])
  })

  it('follows the DevOps road where it runs backwards, and keeps its groups together', () => {
    const c = buildCurriculum({ slug: 'devops', title: 'D', edges: [], nodes: [
      node('o', 'topic', 'Operating System', 1353, 355), node('l', 'label', 'Linux', 1403, 457, 36, 58), node('u', 'subtopic', 'Ubuntu / Debian', 1335, 504),
      node('p', 'topic', 'Provisioning', 2022, 1749), node('s', 'topic', 'Serverless', 1992, 1280), node('v', 'subtopic', 'Vercel', 2010, 1700),
      node('g', 'topic', 'Logs Management', 1186, 2009), node('i', 'topic', 'Infrastructure Monitoring', 1437, 2195), node('k', 'topic', 'Secret Management', 1724, 2195),
    ] })
    expect(outline(c)).toEqual([
      'Operating System: Operating System, Ubuntu / Debian', 'Serverless: Serverless, Vercel', 'Provisioning: Provisioning',
      'Secret Management: Secret Management', 'Infrastructure Monitoring: Infrastructure Monitoring', 'Logs Management: Logs Management',
    ])
    expect(c.stops[0].concepts[1].context).toBe('Operating System: Linux')
  })

  it('does not let filled-in ideas pull drawn ones into the wrong stop', () => {
    const c = buildCurriculum({ slug: 'backend-beginner', title: 'B', edges: [], nodes: [
      node('a', 'topic', 'Learn about APIs', -310, 636), node('u', 'subtopic', 'Authentication', 9, 690), node('j', 'subtopic', 'JWT', 20, 750, 49, 180), node('c', 'topic', 'Caching', -310, 726, 49, 120),
    ] })
    expect(outline(c)).toEqual(['Learn about APIs: Learn about APIs, Authentication, JWT', 'Caching: Caching, HTTP Caching'])
  })

  it('fills in what the beginner DevOps drawing only mentions, sharing ideas with other roadmaps', () => {
    const c = buildCurriculum({ slug: 'devops-beginner', title: 'D', edges: [], nodes: [node('t', 'topic', 'Terraform', 0, 0), node('n', 'topic', 'Nginx', 0, 400)] })
    expect(outline(c)).toEqual(['Terraform: Terraform, Infrastructure as Code', 'Nginx: Nginx, Reverse Proxy, Load Balancing, Caching, SSL / TLS, Rate Limiting'])
    expect(c.stops[1].concepts[2].key).toBe(conceptKey('Load Balancer', 'devops', 'Containers'))
  })
})

describe('two versions of one roadmap', () => {
  it('share ideas, even ones with vague names, and add what the friendly drawing only notes', () => {
    const version = (slug: string) => buildCurriculum({ slug, title: 'B', edges: [], nodes: [
      node('l', 'topic', slug === 'backend' ? 'Pick a Backend Language' : 'Pick a Language', 0, 0), node('c', 'topic', 'Caching', 0, 400), node('t', 'topic', 'Testing', 0, 800),
    ] })
    const keys = (c: ReturnType<typeof version>) => c.stops.map((s) => s.concepts[0].key)
    expect(keys(version('backend-beginner'))).toEqual(keys(version('backend')))
    expect(outline(version('backend-beginner'))[1]).toBe('Caching: Caching, HTTP Caching')
  })
})

describe('conceptKey', () => {
  it('shares the same idea across roadmaps', () => {
    expect(conceptKey('RAG', 'a', 'x')).toBe(conceptKey('What are RAGs?', 'b', 'y'))
    expect(conceptKey('JWT Auth', 'a', 'x')).toBe(conceptKey('JWT ', 'b', 'y'))
  })
  it('can set a name apart on one roadmap only', () => {
    expect(conceptKey('Logs', 'data-engineer', 'Sources of Data')).toBe('logs')
    expect(conceptKey('Logs', 'kubernetes', 'Monitoring and Logging')).toBe('kubernetes/monitoring-and-logging/logs')
    expect(conceptKey('Overview of Kubernetes', 'kubernetes', 'Introduction')).toBe(conceptKey('Kubernetes', 'backend', 'Containers'))
  })
  it('keeps vague names separate, and C, C++ and C# apart', () => {
    expect(conceptKey('Introduction', 'a', 'Introduction')).not.toBe(conceptKey('Introduction', 'b', 'Introduction'))
    expect(new Set(['C', 'C++', 'C#'].map((l) => conceptKey(l, 'a', 'x'))).size).toBe(3)
  })
})
