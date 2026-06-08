# Force-directed Graph Layout

## Project Goal

This project recreates the Observable D3 force-directed graph example with a custom force-directed layout implementation. It uses Canvas for rendering and does not use D3 force simulation internals.

Reference target:

https://observablehq.com/@d3/force-directed-graph/2

## 中文说明

本项目的目标是复刻 Observable 的 D3 force-directed graph 示例，但布局算法不调用 `d3-force`。节点位置、速度、link spring force、charge / repulsion force、center force、alpha cooling、velocity decay、drag reheat 都由项目代码自行实现。

渲染层使用 Canvas，而不是 SVG。这样在 1千节点和 1万节点模式下可以减少 DOM 数量，保持平移、缩放和拖拽的可用性。大图默认使用自定义 Barnes-Hut quadtree 优化排斥力；项目没有使用 `d3-quadtree`。

1万节点模式使用 performance profile：更大的 `theta`、有限的 `distanceMax`、更高的 `alphaMin`，并在冷却稳定后进入 paused 状态。paused 后不会继续执行昂贵的 Barnes-Hut tick，只在 pan、zoom、hover、drag、resize 或配置变化时按需重绘。

## Requirements

- Replicate the behavior and visual style of an Observable force-directed graph.
- Do not use `d3.force` directly.
- Keep the graph interactive at 1k and 10k nodes.
- Implement the layout algorithm locally instead of delegating to a force-layout library.

## Features

- Canvas 2D renderer.
- Custom simulation loop.
- Link spring force.
- Charge / repulsion force.
- Center force.
- Alpha cooling.
- Velocity decay.
- Drag interaction with temporary fixed positions.
- Custom Barnes-Hut quadtree.
- 100 nodes, 1k nodes, and 10k nodes modes.
- Barnes-Hut mode by default, with pairwise mode kept for small-graph debugging.
- Pan and zoom interaction.
- Hover tooltip for node ids.
- Performance metrics and copyable performance reports.
- Pause after cooling so stable 10k graphs stop expensive ticks.
- Dirty rendering in paused state so the 10k graph redraws only when needed.

## Algorithm

Each node stores an id, group, position, velocity, and optional fixed coordinates for dragging.

Each simulation tick applies these steps:

1. Link spring force pulls connected nodes toward a target distance.
2. Charge force pushes nodes apart.
3. Center force gently pulls the graph toward the viewport center.
4. Velocity decay damps motion.
5. Positions are updated from velocity.
6. Alpha cools over time until the simulation pauses.

When a node is dragged, its `fx` and `fy` fields temporarily fix its position. Dragging reheats the simulation so nearby nodes can adjust, and releasing the node lets it move freely again.

## Barnes-Hut Optimization

Naive pairwise repulsion is O(n^2), which becomes too expensive for 10k nodes. This project keeps pairwise repulsion as a debug option, but uses a custom Barnes-Hut quadtree by default.

The quadtree groups nearby nodes into cells. Each cell stores:

- cell bounds;
- child cells;
- leaf node index;
- mass;
- center of mass.

For each node, the simulation traverses the quadtree. If a cell is far enough away, the whole cell is treated as one body at its center of mass. The approximation condition is:

```text
cellWidth / distance < theta
```

This project implements the quadtree itself and does not use `d3-quadtree`.

## Performance Strategy

- Canvas rendering instead of SVG.
- Barnes-Hut repulsion instead of O(n^2) pairwise repulsion for large graphs.
- 10k-specific performance profile.
- Larger `theta` for more aggressive Barnes-Hut approximation in 10k mode.
- `distanceMax` to skip far-away charge calculations.
- Higher `alphaMin` in 10k mode so stable layouts pause earlier.
- Paused state after cooling: no expensive simulation ticks once stable.
- Dirty render in paused state: redraw only after pan, zoom, hover, drag, resize, or config changes.
- Lightweight adaptive rendering for 10k mode.
- Metrics UI updates at low frequency and is collapsed by default.

## How to Run

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Build for production:

```bash
npm run build
```

Then open:

```text
http://127.0.0.1:5173/
```

中文运行方式：

```bash
npm install
npm run dev
npm run build
```

开发服务器默认地址是：

```text
http://127.0.0.1:5173/
```

## How to Verify Restrictions

Search source and dependency files for:

```text
d3-force
forceSimulation
forceManyBody
forceLink
d3.force
d3-quadtree
```

These terms may appear in documentation as restrictions, but they should not appear as imported dependencies or called APIs in the application source.

验收时可以重点检查 `package.json`、`package-lock.json` 和 `src/` 目录，确认没有把 `d3-force` 或 `d3-quadtree` 作为依赖引入，也没有在功能代码中调用 `forceSimulation`、`forceManyBody`、`forceLink` 或 `d3.force`。

## Performance Metrics

The page shows a compact metrics summary by default. Click `显示性能详情` to open rolling statistics and the copy button.

The app also exposes:

```js
window.__forceGraphMetrics.getReport()
window.__forceGraphMetrics.getSnapshot()
window.__forceGraphMetrics.reset()
window.__forceGraphMetrics.getCurrentConfig()
```

Use `复制性能报告` to copy a text report for analysis.

## Known Limitations

- 10k nodes can still be heavy during the initial cooling phase.
- Stable 10k graphs stay usable by pausing simulation after cooling.
- The current implementation prioritizes demonstrating a custom layout and Barnes-Hut optimization, not being a full industrial graph engine.
- Hover detection is still simple and could be improved with a spatial index.
- Simulation still runs on the main thread.

中文限制说明：

- 1万节点初始 cooling 阶段仍然有计算压力。
- 稳定后通过 paused 和 dirty render 保持交互可用。
- 当前重点是证明自定义 force layout 和 Barnes-Hut 优化，而不是完整工业级图引擎。
- hover 命中检测仍可继续用空间索引优化。
- simulation 仍在主线程运行，Web Worker 是下一步最值得做的优化。

## Future Work

- Move simulation to a Web Worker.
- Use typed arrays for node and link data.
- Add a spatial index for hover and drag hit testing.
- Add real datasets.
- Add more layout controls.
- Add automated browser performance tests.

## Presentation Notes

This project implements a force-directed graph layout from scratch. The goal was to reproduce the Observable D3 force-directed graph experience without using D3 force APIs.

The custom simulation includes link spring force, node repulsion, center force, alpha cooling, velocity decay, and drag reheating. Nodes move according to forces and gradually stabilize as alpha cools.

The simple O(n^2) repulsion works for small graphs but is too slow for 10k nodes. Barnes-Hut improves this by grouping far-away nodes into quadtree cells and using each cell's center of mass as an approximation.

The 10k mode stays usable through Canvas rendering, Barnes-Hut charge force, a performance profile, alpha-based pausing, dirty rendering, and low-frequency metrics updates.

The main remaining limitation is that simulation still runs on the main thread during active cooling. Moving simulation to a Web Worker would be the next major improvement.
