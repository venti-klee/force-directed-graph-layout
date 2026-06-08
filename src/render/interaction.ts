import type { GraphSimulation } from "../graph/simulation";
import type { Graph, GraphNode, ViewTransform } from "../graph/types";

interface CanvasInteractionOptions {
  canvas: HTMLCanvasElement;
  graph: Graph;
  simulation: GraphSimulation;
  transform: ViewTransform;
  onHoverNode: (node: GraphNode | null) => void;
  onInteractionActive?: (active: boolean) => void;
  onRenderNeeded?: (reason: string) => void;
}

const minScale = 0.18;
const maxScale = 5;
const hitRadius = 10;

export function attachCanvasInteraction({
  canvas,
  graph,
  simulation,
  transform,
  onHoverNode,
  onInteractionActive,
  onRenderNeeded,
}: CanvasInteractionOptions): () => void {
  let activeNode: GraphNode | null = null;
  let hoveredNode: GraphNode | null = null;
  let isPanning = false;
  let lastClientX = 0;
  let lastClientY = 0;
  let lastHoverCheckTime = 0;

  const toWorld = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = canvas.getBoundingClientRect();

    return {
      x: (clientX - rect.left - transform.x) / transform.scale,
      y: (clientY - rect.top - transform.y) / transform.scale,
    };
  };

  const findNode = (worldX: number, worldY: number): GraphNode | null => {
    const scaledRadius = hitRadius / transform.scale;
    const radiusSquared = scaledRadius * scaledRadius;

    for (let index = graph.nodes.length - 1; index >= 0; index -= 1) {
      const node = graph.nodes[index];
      const dx = worldX - node.x;
      const dy = worldY - node.y;

      if (dx * dx + dy * dy <= radiusSquared) {
        return node;
      }
    }

    return null;
  };

  const handlePointerDown = (event: PointerEvent): void => {
    const world = toWorld(event.clientX, event.clientY);
    activeNode = findNode(world.x, world.y);
    lastClientX = event.clientX;
    lastClientY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
    onInteractionActive?.(true);
    onRenderNeeded?.(activeNode ? "drag-start" : "pan-start");

    if (activeNode) {
      activeNode.fx = world.x;
      activeNode.fy = world.y;
      canvas.style.cursor = "grabbing";
      simulation.restart(0.85);
      onRenderNeeded?.("drag-start");
      return;
    }

    isPanning = true;
    canvas.style.cursor = "grabbing";
  };

  const handlePointerMove = (event: PointerEvent): void => {
    if (activeNode) {
      const world = toWorld(event.clientX, event.clientY);
      activeNode.fx = world.x;
      activeNode.fy = world.y;
      activeNode.x = world.x;
      activeNode.y = world.y;
      simulation.restart(0.35);
      onRenderNeeded?.("drag-move");
      return;
    }

    if (isPanning) {
      transform.x += event.clientX - lastClientX;
      transform.y += event.clientY - lastClientY;
      lastClientX = event.clientX;
      lastClientY = event.clientY;
      onRenderNeeded?.("pan");
      return;
    }

    if (graph.nodes.length >= 10000 && event.timeStamp - lastHoverCheckTime < 80) {
      return;
    }

    lastHoverCheckTime = event.timeStamp;

    const world = toWorld(event.clientX, event.clientY);
    const nextHoveredNode = findNode(world.x, world.y);

    if (nextHoveredNode !== hoveredNode) {
      hoveredNode = nextHoveredNode;
      onHoverNode(hoveredNode);
      onRenderNeeded?.("hover");
    }

    canvas.style.cursor = hoveredNode ? "pointer" : "grab";
  };

  const handlePointerUp = (event: PointerEvent): void => {
    if (activeNode) {
      activeNode.fx = null;
      activeNode.fy = null;
      activeNode = null;
      simulation.restart(0.45);
      onRenderNeeded?.("drag-end");
    }

    isPanning = false;
    onInteractionActive?.(false);
    onRenderNeeded?.("pointer-up");
    canvas.style.cursor = "grab";

    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
  };

  const handleWheel = (event: WheelEvent): void => {
    event.preventDefault();

    const rect = canvas.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;
    const pointerY = event.clientY - rect.top;
    const worldX = (pointerX - transform.x) / transform.scale;
    const worldY = (pointerY - transform.y) / transform.scale;
    const zoom = Math.exp(-event.deltaY * 0.001);
    const nextScale = clamp(transform.scale * zoom, minScale, maxScale);

    transform.x = pointerX - worldX * nextScale;
    transform.y = pointerY - worldY * nextScale;
    transform.scale = nextScale;
    onInteractionActive?.(true);
    window.setTimeout(() => onInteractionActive?.(false), 120);
    onRenderNeeded?.("zoom");
  };

  const handlePointerLeave = (): void => {
    if (!activeNode && !isPanning && hoveredNode) {
      hoveredNode = null;
      onHoverNode(null);
      onRenderNeeded?.("hover-clear");
      canvas.style.cursor = "grab";
    }
  };

  canvas.style.cursor = "grab";
  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerup", handlePointerUp);
  canvas.addEventListener("pointercancel", handlePointerUp);
  canvas.addEventListener("wheel", handleWheel, { passive: false });
  canvas.addEventListener("pointerleave", handlePointerLeave);

  return () => {
    canvas.removeEventListener("pointerdown", handlePointerDown);
    canvas.removeEventListener("pointermove", handlePointerMove);
    canvas.removeEventListener("pointerup", handlePointerUp);
    canvas.removeEventListener("pointercancel", handlePointerUp);
    canvas.removeEventListener("wheel", handleWheel);
    canvas.removeEventListener("pointerleave", handlePointerLeave);
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
