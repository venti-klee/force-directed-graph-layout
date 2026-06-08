import type { PerformanceMetrics } from "../graph/types";

export interface MetricsContext {
  mode: string;
  nodes: number;
  links: number;
  alpha: number;
  chargeMode: PerformanceMetrics["chargeMode"];
  profile: string;
  theta: number;
  distanceMax: number;
  tickSkip: number;
  simulationState: PerformanceMetrics["simulationState"];
  lastRenderReason: string;
}

interface SeriesStats {
  avg: number;
  min: number;
  max: number;
  p95: number;
}

export interface MetricsSnapshot {
  context: MetricsContext;
  sampleCount: number;
  droppedFrames: number;
  fps: SeriesStats;
  tick: SeriesStats;
  render: SeriesStats;
}

const defaultWindowSize = 300;
const droppedFrameMs = 1000 / 30;

export class RollingMetrics {
  private readonly fpsSamples: Float32Array;
  private readonly tickSamples: Float32Array;
  private readonly renderSamples: Float32Array;
  private readonly droppedSamples: Uint8Array;
  private cursor = 0;
  private count = 0;
  private context: MetricsContext;

  constructor(size = defaultWindowSize) {
    this.fpsSamples = new Float32Array(size);
    this.tickSamples = new Float32Array(size);
    this.renderSamples = new Float32Array(size);
    this.droppedSamples = new Uint8Array(size);
    this.context = {
      mode: "\u0031\u0030\u0030 \u8282\u70b9",
      nodes: 0,
      links: 0,
      alpha: 0,
      chargeMode: "barnes-hut",
      profile: "quality",
      theta: 0.9,
      distanceMax: 360,
      tickSkip: 0,
      simulationState: "active",
      lastRenderReason: "startup",
    };
  }

  record(fps: number, tickMs: number, renderMs: number, frameDeltaMs: number): void {
    this.fpsSamples[this.cursor] = fps;
    this.tickSamples[this.cursor] = tickMs;
    this.renderSamples[this.cursor] = renderMs;
    this.droppedSamples[this.cursor] = frameDeltaMs > droppedFrameMs ? 1 : 0;
    this.cursor = (this.cursor + 1) % this.fpsSamples.length;
    this.count = Math.min(this.count + 1, this.fpsSamples.length);
  }

  setContext(context: MetricsContext): void {
    this.context = context;
  }

  reset(): void {
    this.cursor = 0;
    this.count = 0;
  }

  getSnapshot(): MetricsSnapshot {
    return {
      context: this.context,
      sampleCount: this.count,
      droppedFrames: countDroppedFrames(this.droppedSamples, this.count),
      fps: calculateStats(this.fpsSamples, this.count),
      tick: calculateStats(this.tickSamples, this.count),
      render: calculateStats(this.renderSamples, this.count),
    };
  }

  getReport(): string {
    const snapshot = this.getSnapshot();
    const { context } = snapshot;

    return [
      "\u529b\u5bfc\u5411\u56fe\u6027\u80fd\u62a5\u544a",
      `\u6a21\u5f0f: ${context.mode}`,
      `\u6392\u65a5\u6a21\u5f0f: ${formatChargeMode(context.chargeMode)}`,
      `\u914d\u7f6e: ${context.profile}`,
      `\u8282\u70b9: ${context.nodes}`,
      `\u8fb9: ${context.links}`,
      `\u8fd1\u4f3c\u9608\u503c: ${context.theta}`,
      `\u6700\u5927\u8ddd\u79bb: ${context.distanceMax}`,
      `\u8df3\u5e27: ${context.tickSkip}`,
      `\u72b6\u6001: ${formatSimulationState(context.simulationState)}`,
      `\u4e0a\u6b21\u7ed8\u5236\u539f\u56e0: ${formatRenderReason(context.lastRenderReason)}`,
      `\u6837\u672c\u6570: ${snapshot.sampleCount}`,
      `\u6389\u5e27\u6570: ${snapshot.droppedFrames}`,
      "",
      `\u5e27\u7387 \u5e73\u5747: ${formatMetric(snapshot.fps.avg)}`,
      `\u5e27\u7387 \u6700\u4f4e: ${formatMetric(snapshot.fps.min)}`,
      `\u5e27\u7387 P95: ${formatMetric(snapshot.fps.p95)}`,
      `\u5e03\u5c40\u8ba1\u7b97 \u5e73\u5747: ${formatMetric(snapshot.tick.avg)} ms`,
      `\u5e03\u5c40\u8ba1\u7b97 P95: ${formatMetric(snapshot.tick.p95)} ms`,
      `\u5e03\u5c40\u8ba1\u7b97 \u6700\u5927: ${formatMetric(snapshot.tick.max)} ms`,
      `\u7ed8\u5236 \u5e73\u5747: ${formatMetric(snapshot.render.avg)} ms`,
      `\u7ed8\u5236 P95: ${formatMetric(snapshot.render.p95)} ms`,
      `\u7ed8\u5236 \u6700\u5927: ${formatMetric(snapshot.render.max)} ms`,
      `\u51b7\u5374\u503c: ${context.alpha.toFixed(3)}`,
    ].join("\n");
  }
}

function countDroppedFrames(samples: Uint8Array, count: number): number {
  let droppedFrames = 0;

  for (let index = 0; index < count; index += 1) {
    droppedFrames += samples[index];
  }

  return droppedFrames;
}

function calculateStats(samples: Float32Array, count: number): SeriesStats {
  if (count === 0) {
    return { avg: 0, min: 0, max: 0, p95: 0 };
  }

  const values = new Array<number>(count);
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;

  for (let index = 0; index < count; index += 1) {
    const value = samples[index];
    values[index] = value;
    sum += value;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }

  values.sort((a, b) => a - b);

  return {
    avg: sum / count,
    min,
    max,
    p95: values[Math.min(count - 1, Math.floor(count * 0.95))],
  };
}

function formatMetric(value: number): string {
  return value.toFixed(2);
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
