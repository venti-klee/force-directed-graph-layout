import "./style.css";
import { createRandomGraph } from "./graph/generator";
import { GraphSimulation } from "./graph/simulation";
import type {
  Graph,
  GraphNode,
  PerformanceMetrics,
  SimulationConfig,
  ViewTransform,
} from "./graph/types";
import { RollingMetrics, type MetricsContext } from "./perf/metrics";
import { CanvasRenderer } from "./render/canvasRenderer";
import { attachCanvasInteraction } from "./render/interaction";

interface GraphPreset {
  label: string;
  nodeCount: number;
  averageDegree: number;
  seed: number;
  profile: string;
  simulationConfig?: Partial<SimulationConfig>;
}

const presets: GraphPreset[] = [
  {
    label: "\u0031\u0030\u0030 \u8282\u70b9",
    nodeCount: 100,
    averageDegree: 4,
    seed: 100,
    profile: "\u7cbe\u7ec6",
  },
  {
    label: "\u0031\u5343\u8282\u70b9",
    nodeCount: 1000,
    averageDegree: 3,
    seed: 1000,
    profile: "\u5747\u8861",
  },
  {
    label: "\u0031\u4e07\u8282\u70b9",
    nodeCount: 10000,
    averageDegree: 2.4,
    seed: 10000,
    profile: "\u6027\u80fd",
    simulationConfig: {
      alphaMin: 0.08,
      alphaDecay: 0.055,
      velocityDecay: 0.56,
      linkDistance: 34,
      linkStrength: 0.014,
      chargeStrength: 360,
      theta: 1.45,
      distanceMin: 18,
      distanceMax: 250,
      centerStrength: 0.003,
    },
  },
];

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("App root element was not found.");
}

const canvas = document.createElement("canvas");
canvas.className = "graph-canvas";
app.append(canvas);

const controls = document.createElement("div");
controls.className = "graph-controls";
app.append(controls);

const perfPanel = document.createElement("div");
perfPanel.className = "perf-panel";
app.append(perfPanel);

const perfSummary = document.createElement("div");
perfSummary.className = "perf-summary";

const toggleMetricsButton = document.createElement("button");
toggleMetricsButton.type = "button";
toggleMetricsButton.className = "perf-toggle";
toggleMetricsButton.textContent = "\u663e\u793a\u6027\u80fd\u8be6\u60c5";
toggleMetricsButton.addEventListener("click", () => {
  metricsExpanded = !metricsExpanded;
  renderMetricsVisibility();
  markRenderNeeded("metrics-toggle");
});

const perfDetails = document.createElement("div");
perfDetails.className = "perf-details";

const perfStats = document.createElement("pre");
perfStats.className = "perf-stats";

const copyReportButton = document.createElement("button");
copyReportButton.type = "button";
copyReportButton.textContent = "\u590d\u5236\u6027\u80fd\u62a5\u544a";
copyReportButton.addEventListener("click", () => {
  copyPerformanceReport();
});

perfDetails.append(perfStats, copyReportButton);
perfPanel.append(perfSummary, toggleMetricsButton, perfDetails);

const viewport = {
  width: window.innerWidth,
  height: window.innerHeight,
};

const transform: ViewTransform = {
  x: 0,
  y: 0,
  scale: 1,
};

const metrics: PerformanceMetrics = {
  fps: 0,
  tickMs: 0,
  renderMs: 0,
  chargeMode: "barnes-hut",
  profile: "quality",
  theta: 0.9,
  distanceMax: 360,
  tickSkip: 0,
  simulationState: "active",
  lastRenderReason: "startup",
};
const rollingMetrics = new RollingMetrics();

let activePreset = presets[0];
let activeChargeMode: SimulationConfig["chargeMode"] = "barnes-hut";
let hoveredNode: GraphNode | null = null;
let graph: Graph = createGraph(activePreset);
let simulation = createSimulation(graph);
let detachInteraction = attachInteraction();
let lastFrameTime = performance.now();
let frameIndex = 0;
let skipInterval = 1;
let interactionActiveUntil = 0;
let lastStatsUpdateTime = 0;
let lastConsoleReportTime = 0;
let metricsExpanded = false;
let animationFrameId: number | null = null;
let needsRender = true;
let lastRenderReason = "startup";
let previousSimulationState: PerformanceMetrics["simulationState"] = "active";

const renderer = new CanvasRenderer(canvas, (width, height) => {
  viewport.width = width;
  viewport.height = height;
  simulation.setCenter(width, height);
  markRenderNeeded("resize");
});

renderControls();
syncMetricsConfig();
updateMetricsContext();
renderMetricsVisibility();
installMetricsDebugApi();
requestFrame("startup");

window.addEventListener("beforeunload", () => {
  detachInteraction();
  renderer.dispose();
});

function frame(now: number): void {
  animationFrameId = null;
  const frameDelta = now - lastFrameTime;
  lastFrameTime = now;

  if (frameDelta > 0) {
    const instantFps = 1000 / frameDelta;
    metrics.fps = metrics.fps === 0 ? instantFps : metrics.fps * 0.9 + instantFps * 0.1;
  }

  metrics.simulationState = getSimulationState();
  handlePauseTransition(metrics.simulationState);
  const shouldTick = shouldRunSimulationTick(now);

  if (shouldTick) {
    const tickStart = performance.now();
    simulation.tick();
    metrics.tickMs = performance.now() - tickStart;
    skipInterval = getNextSkipInterval(metrics.tickMs);
    metrics.simulationState = getSimulationState();
    handlePauseTransition(metrics.simulationState);
    markRenderNeeded("simulation");
  } else if (!simulation.isActive) {
    metrics.tickMs = 0;
  }

  metrics.tickSkip = skipInterval - 1;
  metrics.lastRenderReason = lastRenderReason;

  let didRender = false;

  if (metrics.simulationState !== "paused" || needsRender) {
    const renderStart = performance.now();
    renderer.render(
      graph,
      simulation.links,
      transform,
      simulation.currentAlpha,
      hoveredNode,
      metrics,
    );
    metrics.renderMs = performance.now() - renderStart;
    needsRender = false;
    didRender = true;
  }

  updateMetricsContext();
  if (metrics.simulationState !== "paused" || didRender) {
    rollingMetrics.record(metrics.fps, metrics.tickMs, metrics.renderMs, frameDelta);
  }
  maybeUpdatePerformancePanel(now);
  maybeLogPerformanceSummary(now);

  if (metrics.simulationState !== "paused" || needsRender) {
    requestFrame("loop");
  }
}

function renderControls(): void {
  controls.replaceChildren(
    ...presets.map((preset) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = preset.label;
      button.className = preset === activePreset ? "is-active" : "";
      button.addEventListener("click", () => {
        if (preset !== activePreset) {
          resetGraph(preset);
        }
      });
      return button;
    }),
    ...(["barnes-hut", "pairwise"] as const).map((chargeMode) => {
      const button = document.createElement("button");
      const isPairwiseDisabled = activePreset.nodeCount >= 10000 && chargeMode === "pairwise";
      button.type = "button";
      button.textContent = formatChargeMode(chargeMode);
      button.className = chargeMode === activeChargeMode ? "is-active" : "";
      button.disabled = isPairwiseDisabled;
      button.title = isPairwiseDisabled ? "\u0031\u4e07\u8282\u70b9\u4e0b\u7981\u7528\u4e24\u4e24\u8ba1\u7b97\uff0c\u907f\u514d\u9875\u9762\u5361\u6b7b\u3002" : "";
      button.addEventListener("click", () => {
        if (!isPairwiseDisabled && chargeMode !== activeChargeMode) {
          activeChargeMode = chargeMode;
          simulation = createSimulation(graph);
          detachInteraction();
          detachInteraction = attachInteraction();
          metrics.tickMs = 0;
          syncMetricsConfig();
          markRenderNeeded("charge-mode");
          renderControls();
        }
      });
      return button;
    }),
  );
}

function resetGraph(preset: GraphPreset): void {
  activePreset = preset;
  activeChargeMode = preset.nodeCount >= 10000 ? "barnes-hut" : activeChargeMode;
  hoveredNode = null;
  transform.x = 0;
  transform.y = 0;
  transform.scale = 1;

  detachInteraction();
  graph = createGraph(preset);
  simulation = createSimulation(graph);
  detachInteraction = attachInteraction();
  metrics.fps = 0;
  metrics.tickMs = 0;
  metrics.renderMs = 0;
  skipInterval = 1;
  frameIndex = 0;
  syncMetricsConfig();
  rollingMetrics.reset();
  lastFrameTime = performance.now();
  markRenderNeeded("graph-reset");
  renderControls();
}

function createSimulation(nextGraph: Graph): GraphSimulation {
  return new GraphSimulation(nextGraph, viewport.width, viewport.height, {
    chargeMode: activeChargeMode,
    ...activePreset.simulationConfig,
  });
}

function createGraph(preset: GraphPreset): Graph {
  return createRandomGraph({
    nodeCount: preset.nodeCount,
    averageDegree: preset.averageDegree,
    seed: preset.seed,
    width: viewport.width,
    height: viewport.height,
  });
}

function attachInteraction(): () => void {
  return attachCanvasInteraction({
    canvas,
    graph,
    simulation,
    transform,
    onHoverNode: (node) => {
      hoveredNode = node;
    },
    onInteractionActive: (active) => {
      interactionActiveUntil = active ? performance.now() + 140 : performance.now() + 60;
    },
    onRenderNeeded: (reason) => {
      markRenderNeeded(reason);
    },
  });
}

function shouldRunSimulationTick(now: number): boolean {
  frameIndex += 1;

  if (!simulation.isActive) {
    return false;
  }

  if (activePreset.nodeCount < 10000) {
    return true;
  }

  if (now < interactionActiveUntil) {
    return frameIndex % 3 === 0;
  }

  if (simulation.currentAlpha < 0.08) {
    return frameIndex % Math.max(skipInterval, 3) === 0;
  }

  return frameIndex % skipInterval === 0;
}

function markRenderNeeded(reason: string): void {
  needsRender = true;
  lastRenderReason = reason;
  metrics.lastRenderReason = reason;
  requestFrame(reason);
}

function requestFrame(reason: string): void {
  if (animationFrameId !== null) {
    return;
  }

  if (metrics.simulationState === "paused" && reason !== "loop") {
    lastFrameTime = performance.now();
  }

  animationFrameId = requestAnimationFrame(frame);
}

function handlePauseTransition(nextState: PerformanceMetrics["simulationState"]): void {
  if (previousSimulationState !== "paused" && nextState === "paused") {
    rollingMetrics.reset();
    metrics.tickMs = 0;
    skipInterval = 1;
    needsRender = true;
    lastRenderReason = "paused";
    metrics.lastRenderReason = "paused";
  }

  previousSimulationState = nextState;
}

function getNextSkipInterval(tickMs: number): number {
  if (activePreset.nodeCount < 10000) {
    return 1;
  }

  if (tickMs > 24) {
    return 3;
  }

  if (tickMs > 14) {
    return 2;
  }

  return 1;
}

function syncMetricsConfig(): void {
  metrics.chargeMode = activeChargeMode;
  metrics.profile = activePreset.profile;
  metrics.theta = activePreset.simulationConfig?.theta ?? 0.9;
  metrics.distanceMax = activePreset.simulationConfig?.distanceMax ?? 360;
}

function updateMetricsContext(): void {
  rollingMetrics.setContext(getMetricsContext());
}

function getMetricsContext(): MetricsContext {
  return {
    mode: activePreset.label,
    nodes: graph.nodes.length,
    links: simulation.links.length,
    alpha: simulation.currentAlpha,
    chargeMode: activeChargeMode,
    profile: activePreset.profile,
    theta: metrics.theta,
    distanceMax: metrics.distanceMax,
    tickSkip: metrics.tickSkip,
    simulationState: metrics.simulationState,
    lastRenderReason,
  };
}

function getSimulationState(): PerformanceMetrics["simulationState"] {
  if (!simulation.isActive) {
    return "paused";
  }

  if (simulation.currentAlpha < 0.2) {
    return "cooling";
  }

  return "active";
}

function renderMetricsVisibility(): void {
  perfPanel.classList.toggle("is-expanded", metricsExpanded);
  perfDetails.hidden = !metricsExpanded;
  toggleMetricsButton.textContent = metricsExpanded ? "\u9690\u85cf\u6027\u80fd\u8be6\u60c5" : "\u663e\u793a\u6027\u80fd\u8be6\u60c5";
}

function maybeUpdatePerformancePanel(now: number): void {
  if (now - lastStatsUpdateTime < 500) {
    return;
  }

  lastStatsUpdateTime = now;
  const snapshot = rollingMetrics.getSnapshot();
  perfSummary.textContent = [
    `\u8282\u70b9 ${snapshot.context.nodes}`,
    `\u5e27\u7387 ${metrics.fps.toFixed(1)}`,
    `\u5e03\u5c40\u8ba1\u7b97 ${metrics.tickMs.toFixed(1)}ms`,
    `\u7ed8\u5236 ${metrics.renderMs.toFixed(1)}ms`,
    `\u51b7\u5374\u503c ${snapshot.context.alpha.toFixed(3)}`,
    formatSimulationState(snapshot.context.simulationState),
  ].join(" | ");

  if (!metricsExpanded) {
    return;
  }

  perfStats.textContent = [
    `\u6eda\u52a8\u7edf\u8ba1\u5e27\u6570 ${snapshot.sampleCount}`,
    `\u5e27\u7387 \u5e73\u5747 ${snapshot.fps.avg.toFixed(1)} / \u6700\u4f4e ${snapshot.fps.min.toFixed(1)} / P95 ${snapshot.fps.p95.toFixed(1)}`,
    `\u5e03\u5c40\u8ba1\u7b97 \u5e73\u5747 ${snapshot.tick.avg.toFixed(2)} / P95 ${snapshot.tick.p95.toFixed(2)} / \u6700\u5927 ${snapshot.tick.max.toFixed(2)} ms`,
    `\u7ed8\u5236 \u5e73\u5747 ${snapshot.render.avg.toFixed(2)} / P95 ${snapshot.render.p95.toFixed(2)} / \u6700\u5927 ${snapshot.render.max.toFixed(2)} ms`,
    `\u6389\u5e27\u6570 ${snapshot.droppedFrames}`,
    `\u6a21\u5f0f ${snapshot.context.mode} / \u6392\u65a5\u6a21\u5f0f ${formatChargeMode(snapshot.context.chargeMode)}`,
    `\u914d\u7f6e ${snapshot.context.profile} / \u8fd1\u4f3c\u9608\u503c ${snapshot.context.theta} / \u6700\u5927\u8ddd\u79bb ${snapshot.context.distanceMax}`,
    `\u8df3\u5e27 ${snapshot.context.tickSkip} / \u51b7\u5374\u503c ${snapshot.context.alpha.toFixed(3)}`,
    `\u72b6\u6001 ${formatSimulationState(snapshot.context.simulationState)}`,
    `\u4e0a\u6b21\u7ed8\u5236\u539f\u56e0 ${formatRenderReason(snapshot.context.lastRenderReason)}`,
  ].join("\n");
}

function maybeLogPerformanceSummary(now: number): void {
  if (activePreset.nodeCount < 10000 || now - lastConsoleReportTime < 5000) {
    return;
  }

  lastConsoleReportTime = now;
  console.info(rollingMetrics.getReport());
}

async function copyPerformanceReport(): Promise<void> {
  const report = rollingMetrics.getReport();

  try {
    await copyTextToClipboard(report);
    copyReportButton.textContent = "\u5df2\u590d\u5236";
    window.setTimeout(() => {
      copyReportButton.textContent = "\u590d\u5236\u6027\u80fd\u62a5\u544a";
    }, 1200);
  } catch (error) {
    console.info(report);
    console.warn("\u590d\u5236\u6027\u80fd\u62a5\u544a\u5931\u8d25\uff0c\u8bf7\u4ece\u63a7\u5236\u53f0\u624b\u52a8\u590d\u5236\u3002", error);
    copyReportButton.textContent = "\u590d\u5236\u5931\u8d25\uff0c\u8bf7\u6253\u5f00\u63a7\u5236\u53f0\u624b\u52a8\u590d\u5236";
    window.setTimeout(() => {
      copyReportButton.textContent = "\u590d\u5236\u6027\u80fd\u62a5\u544a";
    }, 2400);
  }
}

async function copyTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall back to execCommand below when the async Clipboard API is blocked.
    }
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "true");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  textarea.focus();
  textarea.select();

  try {
    const copied = document.execCommand("copy");

    if (!copied) {
      throw new Error("document.execCommand('copy') returned false.");
    }
  } finally {
    textarea.remove();
  }
}

function installMetricsDebugApi(): void {
  window.__forceGraphMetrics = {
    getReport: () => rollingMetrics.getReport(),
    getSnapshot: () => rollingMetrics.getSnapshot(),
    reset: () => rollingMetrics.reset(),
    getCurrentConfig: () => getMetricsContext(),
  };
}

function formatChargeMode(chargeMode: SimulationConfig["chargeMode"]): string {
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

function formatRenderReason(reason: string): string {
  const labels: Record<string, string> = {
    startup: "\u542f\u52a8",
    resize: "\u7a97\u53e3\u53d8\u5316",
    simulation: "\u5e03\u5c40\u66f4\u65b0",
    paused: "\u6682\u505c",
    "graph-reset": "\u5207\u6362\u56fe\u89c4\u6a21",
    "charge-mode": "\u5207\u6362\u6392\u65a5\u6a21\u5f0f",
    "metrics-toggle": "\u6027\u80fd\u9762\u677f",
    "drag-start": "\u5f00\u59cb\u62d6\u62fd",
    "drag-move": "\u62d6\u62fd\u8282\u70b9",
    "drag-end": "\u7ed3\u675f\u62d6\u62fd",
    "pan-start": "\u5f00\u59cb\u5e73\u79fb",
    pan: "\u5e73\u79fb\u753b\u5e03",
    zoom: "\u7f29\u653e\u753b\u5e03",
    hover: "\u60ac\u505c\u8282\u70b9",
    "hover-clear": "\u6e05\u9664\u60ac\u505c",
    "pointer-up": "\u6307\u9488\u91ca\u653e",
  };

  return labels[reason] ?? reason;
}

declare global {
  interface Window {
    __forceGraphMetrics: {
      getReport: () => string;
      getSnapshot: () => ReturnType<RollingMetrics["getSnapshot"]>;
      reset: () => void;
      getCurrentConfig: () => MetricsContext;
    };
  }
}
