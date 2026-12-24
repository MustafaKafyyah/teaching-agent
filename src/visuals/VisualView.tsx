import type { ComponentType } from 'react'
import type { SimId, Visual } from '../../shared/visual.ts'
import { SceneView } from './Scene.tsx'
import { Averages, Clusters, Descent, Threshold } from './sims/learning.tsx'
import { Embeddings, Sampling } from './sims/language.tsx'
import { Https } from './sims/Https.tsx'
import { Balancer, IndexSearch, RateLimit } from './sims/systems.tsx'
import './visuals.css'

const SIM: Record<SimId, ComponentType> = {
  https: () => <Https />, http: () => <Https start="http" />, sampling: Sampling, embeddings: Embeddings, descent: Descent, averages: Averages, threshold: Threshold,
  clusters: Clusters, 'rate-limit': RateLimit, balancer: Balancer, index: IndexSearch,
}

/** The picture on its own; the page around it supplies the heading. */
export default function VisualView({ visual }: { visual: Visual }) {
  if (visual.kind !== 'sim') return <SceneView scene={visual} />
  const Sim = SIM[visual.sim]
  return <div className="sim"><Sim /></div>
}
