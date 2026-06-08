import { QuadtreeBuilder, type QuadCell } from "./quadtree";
import type { Graph, IndexedGraphLink, SimulationConfig } from "./types";

const defaultConfig: SimulationConfig = {
  alpha: 1,
  alphaMin: 0.002,
  alphaDecay: 0.018,
  velocityDecay: 0.38,
  linkDistance: 58,
  linkStrength: 0.035,
  chargeStrength: 1150,
  chargeMode: "barnes-hut",
  theta: 0.9,
  distanceMin: 24,
  distanceMax: 360,
  centerStrength: 0.006,
};

export class GraphSimulation {
  readonly graph: Graph;
  readonly links: IndexedGraphLink[];
  readonly config: SimulationConfig;

  private alpha: number;
  private centerX: number;
  private centerY: number;
  private readonly quadtreeBuilder = new QuadtreeBuilder();
  private readonly traversalStack: QuadCell[] = [];

  constructor(
    graph: Graph,
    width: number,
    height: number,
    config: Partial<SimulationConfig> = {},
  ) {
    this.graph = graph;
    this.config = { ...defaultConfig, ...config };
    this.links = indexLinks(graph);
    this.alpha = this.config.alpha;
    this.centerX = width / 2;
    this.centerY = height / 2;
  }

  get currentAlpha(): number {
    return this.alpha;
  }

  get isActive(): boolean {
    return this.alpha > this.config.alphaMin;
  }

  setCenter(width: number, height: number): void {
    this.centerX = width / 2;
    this.centerY = height / 2;
  }

  restart(alpha = 0.7): void {
    this.alpha = Math.max(this.alpha, alpha);
  }

  tick(): void {
    if (!this.isActive) {
      return;
    }

    this.applyLinkForce();
    this.applyChargeForce();
    this.applyCenterForce();
    this.integrate();
    this.alpha *= 1 - this.config.alphaDecay;
  }

  private applyLinkForce(): void {
    const nodes = this.graph.nodes;
    const distance = this.config.linkDistance;
    const strength = this.config.linkStrength * this.alpha;

    for (const link of this.links) {
      const source = nodes[link.source];
      const target = nodes[link.target];
      let dx = target.x - source.x;
      let dy = target.y - source.y;
      let length = Math.hypot(dx, dy);

      if (length === 0) {
        dx = (Math.random() - 0.5) * 1e-6;
        dy = (Math.random() - 0.5) * 1e-6;
        length = Math.hypot(dx, dy);
      }

      const value = link.value ?? 1;
      const targetDistance = distance * (1 + (value - 1) * 0.12);
      const force = ((length - targetDistance) / length) * strength;
      const fx = dx * force * 0.5;
      const fy = dy * force * 0.5;

      target.vx -= fx;
      target.vy -= fy;
      source.vx += fx;
      source.vy += fy;
    }
  }

  private applyChargeForce(): void {
    if (this.config.chargeMode === "pairwise") {
      this.applyPairwiseChargeForce();
      return;
    }

    this.applyBarnesHutChargeForce();
  }

  private applyPairwiseChargeForce(): void {
    const nodes = this.graph.nodes;
    const strength = this.config.chargeStrength * this.alpha;
    const minDistanceSquared = this.config.distanceMin * this.config.distanceMin;
    const maxDistanceSquared = this.config.distanceMax * this.config.distanceMax;

    for (let sourceIndex = 0; sourceIndex < nodes.length - 1; sourceIndex += 1) {
      const source = nodes[sourceIndex];

      for (let targetIndex = sourceIndex + 1; targetIndex < nodes.length; targetIndex += 1) {
        const target = nodes[targetIndex];
        let dx = target.x - source.x;
        let dy = target.y - source.y;
        let distanceSquared = dx * dx + dy * dy;

        if (distanceSquared === 0) {
          dx = (Math.random() - 0.5) * 1e-6;
          dy = (Math.random() - 0.5) * 1e-6;
          distanceSquared = dx * dx + dy * dy;
        }

        distanceSquared = Math.max(
          minDistanceSquared,
          Math.min(maxDistanceSquared, distanceSquared),
        );

        const distance = Math.sqrt(distanceSquared);
        const force = strength / distanceSquared;
        const fx = (dx / distance) * force;
        const fy = (dy / distance) * force;

        source.vx -= fx;
        source.vy -= fy;
        target.vx += fx;
        target.vy += fy;
      }
    }
  }

  private applyBarnesHutChargeForce(): void {
    const nodes = this.graph.nodes;
    const root = this.quadtreeBuilder.build(nodes);

    for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex += 1) {
      this.applyBarnesHutStackForce(nodeIndex, root);
    }
  }

  private applyBarnesHutStackForce(nodeIndex: number, root: QuadCell): void {
    const node = this.graph.nodes[nodeIndex];
    const maxDistanceSquared = this.config.distanceMax * this.config.distanceMax;
    const stack = this.traversalStack;
    stack.length = 0;
    stack.push(root);

    while (stack.length > 0) {
      const cell = stack.pop();

      if (!cell || cell.mass === 0) {
        continue;
      }

      if (distanceToCellSquared(node.x, node.y, cell) > maxDistanceSquared) {
        continue;
      }

      const isLeaf = cell.children[0] === null;

      if (isLeaf && cell.nodeIndex === nodeIndex && cell.mass <= 1) {
        continue;
      }

      let dx = cell.centerX - node.x;
      let dy = cell.centerY - node.y;
      let distanceSquared = dx * dx + dy * dy;

      if (distanceSquared === 0) {
        dx = (nodeIndex % 2 === 0 ? 1 : -1) * 1e-6;
        dy = (nodeIndex % 3 === 0 ? 1 : -1) * 1e-6;
        distanceSquared = dx * dx + dy * dy;
      }

      const width = cell.x1 - cell.x0;
      const distance = Math.sqrt(distanceSquared);

      // Barnes-Hut approximation: when cellWidth / distance < theta, the cell is
      // far enough away that its entire mass can stand in for all child nodes.
      if (isLeaf || width / distance < this.config.theta) {
        this.applyApproximateCharge(nodeIndex, dx, dy, distanceSquared, cell.mass);
        continue;
      }

      const children = cell.children;

      if (children[0]) {
        stack.push(children[0]);
      }
      if (children[1]) {
        stack.push(children[1]);
      }
      if (children[2]) {
        stack.push(children[2]);
      }
      if (children[3]) {
        stack.push(children[3]);
      }
    }
  }

  private applyApproximateCharge(
    nodeIndex: number,
    dx: number,
    dy: number,
    distanceSquared: number,
    mass: number,
  ): void {
    const node = this.graph.nodes[nodeIndex];
    const minDistanceSquared = this.config.distanceMin * this.config.distanceMin;
    const maxDistanceSquared = this.config.distanceMax * this.config.distanceMax;

    if (distanceSquared > maxDistanceSquared) {
      return;
    }

    const clampedDistanceSquared = Math.max(minDistanceSquared, distanceSquared);
    const distance = Math.sqrt(clampedDistanceSquared);
    const force = (this.config.chargeStrength * this.alpha * mass) / clampedDistanceSquared;

    node.vx -= (dx / distance) * force;
    node.vy -= (dy / distance) * force;
  }

  private applyCenterForce(): void {
    const strength = this.config.centerStrength * this.alpha;

    for (const node of this.graph.nodes) {
      node.vx += (this.centerX - node.x) * strength;
      node.vy += (this.centerY - node.y) * strength;
    }
  }

  private integrate(): void {
    const decay = 1 - this.config.velocityDecay;

    for (const node of this.graph.nodes) {
      if (node.fx != null) {
        node.x = node.fx;
        node.vx = 0;
      } else {
        node.vx *= decay;
        node.x += node.vx;
      }

      if (node.fy != null) {
        node.y = node.fy;
        node.vy = 0;
      } else {
        node.vy *= decay;
        node.y += node.vy;
      }
    }
  }
}

function indexLinks(graph: Graph): IndexedGraphLink[] {
  const nodeIndexById = new Map<string, number>();

  graph.nodes.forEach((node, index) => {
    nodeIndexById.set(node.id, index);
  });

  return graph.links.map((link) => {
    const source = nodeIndexById.get(link.source);
    const target = nodeIndexById.get(link.target);

    if (source == null || target == null) {
      throw new Error(`Invalid link references: ${link.source} -> ${link.target}`);
    }

    return {
      source,
      target,
      value: link.value,
    };
  });
}

function distanceToCellSquared(x: number, y: number, cell: QuadCell): number {
  const dx = x < cell.x0 ? cell.x0 - x : x > cell.x1 ? x - cell.x1 : 0;
  const dy = y < cell.y0 ? cell.y0 - y : y > cell.y1 ? y - cell.y1 : 0;

  return dx * dx + dy * dy;
}
