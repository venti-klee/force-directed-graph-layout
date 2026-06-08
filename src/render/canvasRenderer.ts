import type {
  Graph,
  GraphNode,
  IndexedGraphLink,
  PerformanceMetrics,
  ViewTransform,
} from "../graph/types";

const nodeColors = [
  "#1f77b4",
  "#ff7f0e",
  "#2ca02c",
  "#d62728",
  "#9467bd",
  "#8c564b",
  "#e377c2",
  "#7f7f7f",
  "#bcbd22",
  "#17becf",
];

const smallGraphNodeRadius = 5;
const mediumGraphNodeRadius = 3.5;
const largeGraphNodeRadius = 2.1;
const hoveredNodeRadius = 6;
const statusX = 16;
const statusY = 96;

export class CanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly resizeObserver: ResizeObserver;
  private pixelRatio = 1;

  constructor(canvas: HTMLCanvasElement, onResize: (width: number, height: number) => void) {
    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Canvas 2D context is not available.");
    }

    this.canvas = canvas;
    this.context = context;
    this.resizeObserver = new ResizeObserver(() => {
      const size = this.resize();
      onResize(size.width, size.height);
    });
    this.resizeObserver.observe(canvas);
    const size = this.resize();
    onResize(size.width, size.height);
  }

  render(
    graph: Graph,
    links: IndexedGraphLink[],
    transform: ViewTransform,
    alpha: number,
    hoveredNode: GraphNode | null,
    metrics: PerformanceMetrics,
  ): void {
    this.clear();
    this.applyViewTransform(transform);
    this.drawLinks(graph, links, transform.scale);
    this.drawNodes(graph, hoveredNode, transform.scale);
    this.resetTransform();
    this.drawStatus(graph.nodes.length, links.length, alpha, hoveredNode, metrics);
    this.drawTooltip(hoveredNode, transform);
  }

  dispose(): void {
    this.resizeObserver.disconnect();
  }

  private drawLinks(graph: Graph, links: IndexedGraphLink[], scale: number): void {
    const nodes = graph.nodes;
    const step = getLinkStep(graph.nodes.length, scale);

    this.context.save();
    this.context.strokeStyle =
      graph.nodes.length >= 10000 ? "rgba(100, 116, 139, 0.18)" : "rgba(100, 116, 139, 0.36)";
    this.context.lineWidth =
      graph.nodes.length >= 10000 ? Math.max(0.3, 0.6 / scale) : Math.max(0.6, 0.9 / scale);
    this.context.beginPath();

    for (let index = 0; index < links.length; index += step) {
      const link = links[index];
      const source = nodes[link.source];
      const target = nodes[link.target];
      this.context.moveTo(source.x, source.y);
      this.context.lineTo(target.x, target.y);
    }

    this.context.stroke();
    this.context.restore();
  }

  private drawNodes(graph: Graph, hoveredNode: GraphNode | null, scale: number): void {
    const radius = getNodeRadius(graph.nodes.length);
    const shouldStroke = graph.nodes.length < 3000 || scale > 1.25;

    this.context.save();
    this.context.strokeStyle = "#ffffff";
    this.context.lineWidth = graph.nodes.length >= 10000 ? 0.75 : 1.5;

    for (const node of graph.nodes) {
      this.context.fillStyle = nodeColors[node.group % nodeColors.length];
      this.context.beginPath();
      this.context.arc(
        node.x,
        node.y,
        node === hoveredNode ? hoveredNodeRadius : radius,
        0,
        Math.PI * 2,
      );
      this.context.fill();

      if (shouldStroke || node === hoveredNode) {
        this.context.stroke();
      }
    }

    this.context.restore();
  }

  private drawStatus(
    nodeCount: number,
    linkCount: number,
    alpha: number,
    hoveredNode: GraphNode | null,
    metrics: PerformanceMetrics,
  ): void {
    this.context.save();
    this.context.shadowColor = "rgba(15, 23, 42, 0.08)";
    this.context.shadowBlur = 18;
    this.context.fillStyle = "rgba(255, 255, 255, 0.82)";
    this.context.beginPath();
    this.context.roundRect(statusX, statusY, 252, hoveredNode ? 170 : 150, 10);
    this.context.fill();
    this.context.shadowBlur = 0;
    this.context.fillStyle = "#475569";
    this.context.font = "12px Inter, system-ui, sans-serif";
    this.context.textAlign = "left";
    this.context.textBaseline = "middle";
    this.context.fillText(`\u8282\u70b9 ${nodeCount}`, statusX + 12, statusY + 20);
    this.context.fillText(`\u8fb9 ${linkCount}`, statusX + 126, statusY + 20);
    this.context.fillText(`\u5e27\u7387 ${metrics.fps.toFixed(1)}`, statusX + 12, statusY + 42);
    this.context.fillText(`\u5e03\u5c40\u8ba1\u7b97 ${metrics.tickMs.toFixed(1)}ms`, statusX + 126, statusY + 42);
    this.context.fillText(`\u7ed8\u5236 ${metrics.renderMs.toFixed(1)}ms`, statusX + 12, statusY + 64);
    this.context.fillText(`\u51b7\u5374\u503c ${alpha.toFixed(3)}`, statusX + 126, statusY + 64);
    this.context.fillText(`\u6392\u65a5\u6a21\u5f0f ${formatChargeMode(metrics.chargeMode)}`, statusX + 12, statusY + 86);
    this.context.fillText(`\u914d\u7f6e ${metrics.profile}`, statusX + 126, statusY + 86);
    this.context.fillText(`\u8fd1\u4f3c\u9608\u503c ${metrics.theta.toFixed(2)}`, statusX + 12, statusY + 108);
    this.context.fillText(`\u6700\u5927\u8ddd\u79bb ${metrics.distanceMax}`, statusX + 126, statusY + 108);
    this.context.fillText(`\u8df3\u5e27 ${metrics.tickSkip}`, statusX + 12, statusY + 130);
    this.context.fillText(formatSimulationState(metrics.simulationState), statusX + 126, statusY + 130);

    if (hoveredNode) {
      this.context.fillText(`\u60ac\u505c ${hoveredNode.id}`, statusX + 12, statusY + 152);
    }

    this.context.restore();
  }

  private drawTooltip(hoveredNode: GraphNode | null, transform: ViewTransform): void {
    if (!hoveredNode) {
      return;
    }

    const screenX = hoveredNode.x * transform.scale + transform.x;
    const screenY = hoveredNode.y * transform.scale + transform.y;
    const label = hoveredNode.id;

    this.context.save();
    this.context.font = "12px Inter, system-ui, sans-serif";

    const textWidth = this.context.measureText(label).width;
    const paddingX = 9;
    const boxWidth = textWidth + paddingX * 2;
    const boxHeight = 26;
    const boxX = screenX + 12;
    const boxY = screenY - boxHeight - 10;

    this.context.shadowColor = "rgba(15, 23, 42, 0.22)";
    this.context.shadowBlur = 12;
    this.context.fillStyle = "rgba(15, 23, 42, 0.9)";
    this.context.beginPath();
    this.context.roundRect(boxX, boxY, boxWidth, boxHeight, 7);
    this.context.fill();
    this.context.shadowBlur = 0;
    this.context.fillStyle = "#ffffff";
    this.context.textAlign = "left";
    this.context.textBaseline = "middle";
    this.context.fillText(label, boxX + paddingX, boxY + boxHeight / 2);
    this.context.restore();
  }

  private clear(): void {
    const { width, height } = this.canvas.getBoundingClientRect();

    this.resetTransform();
    this.context.clearRect(0, 0, width, height);
    this.context.fillStyle = "#f8fafc";
    this.context.fillRect(0, 0, width, height);
  }

  private applyViewTransform(transform: ViewTransform): void {
    this.context.setTransform(
      this.pixelRatio * transform.scale,
      0,
      0,
      this.pixelRatio * transform.scale,
      this.pixelRatio * transform.x,
      this.pixelRatio * transform.y,
    );
  }

  private resetTransform(): void {
    this.context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
  }

  private resize(): { width: number; height: number } {
    const { width, height } = this.canvas.getBoundingClientRect();
    this.pixelRatio = window.devicePixelRatio || 1;

    this.canvas.width = Math.max(1, Math.floor(width * this.pixelRatio));
    this.canvas.height = Math.max(1, Math.floor(height * this.pixelRatio));
    this.resetTransform();

    return { width, height };
  }
}

function formatChargeMode(chargeMode: PerformanceMetrics["chargeMode"]): string {
  return chargeMode === "barnes-hut" ? "Barnes-Hut" : "\u4e24\u4e24\u8ba1\u7b97";
}

function formatSimulationState(state: PerformanceMetrics["simulationState"]): string {
  if (state === "active") {
    return "\u8fd0\u884c\u4e2d";
  }

  if (state === "cooling") {
    return "\u51b7\u5374\u4e2d";
  }

  return "\u5df2\u6682\u505c";
}

function getNodeRadius(nodeCount: number): number {
  if (nodeCount >= 10000) {
    return largeGraphNodeRadius;
  }

  if (nodeCount >= 1000) {
    return mediumGraphNodeRadius;
  }

  return smallGraphNodeRadius;
}

function getLinkStep(nodeCount: number, scale: number): number {
  if (nodeCount < 10000) {
    return 1;
  }

  if (scale < 0.35) {
    return 8;
  }

  if (scale < 0.7) {
    return 4;
  }

  if (scale < 1) {
    return 2;
  }

  return 1;
}
