import type { Graph } from "./types";

interface RandomGraphOptions {
  nodeCount?: number;
  linkCount?: number;
  averageDegree?: number;
  seed?: number;
  width: number;
  height: number;
}

export function createRandomGraph({
  nodeCount = 100,
  linkCount,
  averageDegree,
  seed = 1,
  width,
  height,
}: RandomGraphOptions): Graph {
  const random = createSeededRandom(seed);
  const targetLinkCount =
    linkCount ?? Math.max(0, Math.round((nodeCount * (averageDegree ?? 4)) / 2));
  const centerX = width / 2;
  const centerY = height / 2;
  const spread = Math.min(width, height) * 0.28;
  const nodes = Array.from({ length: nodeCount }, (_, index) => {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random()) * spread;

    return {
      id: `node-${index}`,
      group: index % 8,
      x: centerX + Math.cos(angle) * radius,
      y: centerY + Math.sin(angle) * radius,
      vx: 0,
      vy: 0,
    };
  });

  const links = [];
  const used = new Set<string>();
  const maxUndirectedLinks = (nodeCount * (nodeCount - 1)) / 2;
  const safeTargetLinkCount = Math.min(targetLinkCount, maxUndirectedLinks);

  while (links.length < safeTargetLinkCount) {
    const sourceIndex = Math.floor(random() * nodeCount);
    const targetIndex = Math.floor(random() * nodeCount);

    if (sourceIndex === targetIndex) {
      continue;
    }

    const low = Math.min(sourceIndex, targetIndex);
    const high = Math.max(sourceIndex, targetIndex);
    const key = `${low}-${high}`;

    if (used.has(key)) {
      continue;
    }

    used.add(key);
    links.push({
      source: nodes[sourceIndex].id,
      target: nodes[targetIndex].id,
      value: 1 + Math.floor(random() * 3),
    });
  }

  return { nodes, links };
}

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;

  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
