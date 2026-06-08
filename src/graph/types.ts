export type NodeId = string;

export interface GraphNode {
  id: NodeId;
  group: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fx?: number | null;
  fy?: number | null;
}

export interface GraphLink {
  source: NodeId;
  target: NodeId;
  value?: number;
}

export interface IndexedGraphLink {
  source: number;
  target: number;
  value?: number;
}

export interface Graph {
  nodes: GraphNode[];
  links: GraphLink[];
}

export interface SimulationConfig {
  alpha: number;
  alphaMin: number;
  alphaDecay: number;
  velocityDecay: number;
  linkDistance: number;
  linkStrength: number;
  chargeStrength: number;
  chargeMode: "pairwise" | "barnes-hut";
  theta: number;
  distanceMin: number;
  distanceMax: number;
  centerStrength: number;
}

export interface ViewTransform {
  x: number;
  y: number;
  scale: number;
}

export interface PerformanceMetrics {
  fps: number;
  tickMs: number;
  renderMs: number;
  chargeMode: SimulationConfig["chargeMode"];
  profile: string;
  theta: number;
  distanceMax: number;
  tickSkip: number;
  simulationState: "active" | "cooling" | "paused";
  lastRenderReason: string;
}
