import type { GraphNode } from "./types";

const maxDepth = 22;
const minCellSize = 1e-3;

export interface QuadCell {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  children: [QuadCell | null, QuadCell | null, QuadCell | null, QuadCell | null];
  nodeIndex: number;
  mass: number;
  centerX: number;
  centerY: number;
}

export class QuadtreeBuilder {
  private readonly cells: QuadCell[] = [];
  private cellCount = 0;

  build(nodes: GraphNode[]): QuadCell {
    this.cellCount = 0;

    const bounds = getSquareBounds(nodes);
    const root = this.createCell(bounds.x0, bounds.y0, bounds.x1, bounds.y1);

    for (let index = 0; index < nodes.length; index += 1) {
      this.insertNode(root, nodes, index, 0);
    }

    this.accumulateMass(root, nodes);
    return root;
  }

  private createCell(x0: number, y0: number, x1: number, y1: number): QuadCell {
    let cell = this.cells[this.cellCount];

    if (!cell) {
      cell = {
        x0,
        y0,
        x1,
        y1,
        children: [null, null, null, null],
        nodeIndex: -1,
        mass: 0,
        centerX: 0,
        centerY: 0,
      };
      this.cells.push(cell);
    }

    this.cellCount += 1;
    cell.x0 = x0;
    cell.y0 = y0;
    cell.x1 = x1;
    cell.y1 = y1;
    cell.children[0] = null;
    cell.children[1] = null;
    cell.children[2] = null;
    cell.children[3] = null;
    cell.nodeIndex = -1;
    cell.mass = 0;
    cell.centerX = 0;
    cell.centerY = 0;
    return cell;
  }

  private insertNode(cell: QuadCell, nodes: GraphNode[], nodeIndex: number, depth: number): void {
    if (cell.mass === 0 && cell.nodeIndex === -1 && !hasChildren(cell)) {
      cell.nodeIndex = nodeIndex;
      cell.mass = 1;
      return;
    }

    if (depth >= maxDepth || cell.x1 - cell.x0 <= minCellSize) {
      // Extremely close or identical coordinates are represented as extra mass
      // in this leaf so insertion cannot recurse forever.
      cell.mass += 1;
      return;
    }

    if (!hasChildren(cell)) {
      this.subdivide(cell);
      const existingNodeIndex = cell.nodeIndex;
      cell.nodeIndex = -1;

      if (existingNodeIndex !== -1) {
        this.insertNode(this.childForNode(cell, nodes[existingNodeIndex]), nodes, existingNodeIndex, depth + 1);
      }
    }

    this.insertNode(this.childForNode(cell, nodes[nodeIndex]), nodes, nodeIndex, depth + 1);
    cell.mass += 1;
  }

  private subdivide(cell: QuadCell): void {
    const midX = (cell.x0 + cell.x1) / 2;
    const midY = (cell.y0 + cell.y1) / 2;

    cell.children[0] = this.createCell(cell.x0, cell.y0, midX, midY);
    cell.children[1] = this.createCell(midX, cell.y0, cell.x1, midY);
    cell.children[2] = this.createCell(cell.x0, midY, midX, cell.y1);
    cell.children[3] = this.createCell(midX, midY, cell.x1, cell.y1);
  }

  private childForNode(cell: QuadCell, node: GraphNode): QuadCell {
    const midX = (cell.x0 + cell.x1) / 2;
    const midY = (cell.y0 + cell.y1) / 2;
    const east = node.x >= midX ? 1 : 0;
    const south = node.y >= midY ? 2 : 0;
    const child = cell.children[east + south];

    if (!child) {
      throw new Error("Quadtree child was not initialized.");
    }

    return child;
  }

  private accumulateMass(cell: QuadCell, nodes: GraphNode[]): void {
    if (!hasChildren(cell)) {
      if (cell.nodeIndex === -1) {
        cell.centerX = (cell.x0 + cell.x1) / 2;
        cell.centerY = (cell.y0 + cell.y1) / 2;
        return;
      }

      const node = nodes[cell.nodeIndex];
      cell.centerX = node.x;
      cell.centerY = node.y;
      return;
    }

    let mass = 0;
    let weightedX = 0;
    let weightedY = 0;

    for (const child of cell.children) {
      if (!child || child.mass === 0) {
        continue;
      }

      this.accumulateMass(child, nodes);
      mass += child.mass;
      weightedX += child.centerX * child.mass;
      weightedY += child.centerY * child.mass;
    }

    cell.mass = mass;
    cell.centerX = mass === 0 ? (cell.x0 + cell.x1) / 2 : weightedX / mass;
    cell.centerY = mass === 0 ? (cell.y0 + cell.y1) / 2 : weightedY / mass;
  }
}

function getSquareBounds(nodes: GraphNode[]): { x0: number; y0: number; x1: number; y1: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const node of nodes) {
    minX = Math.min(minX, node.x);
    minY = Math.min(minY, node.y);
    maxX = Math.max(maxX, node.x);
    maxY = Math.max(maxY, node.y);
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return { x0: -1, y0: -1, x1: 1, y1: 1 };
  }

  const padding = 1;
  const width = Math.max(maxX - minX, maxY - minY, minCellSize) + padding * 2;
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const halfSize = width / 2;

  return {
    x0: centerX - halfSize,
    y0: centerY - halfSize,
    x1: centerX + halfSize,
    y1: centerY + halfSize,
  };
}

function hasChildren(cell: QuadCell): boolean {
  return cell.children[0] !== null;
}
