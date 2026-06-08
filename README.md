# Force-directed Graph Layout

一个 Canvas 版力导向图布局 demo，目标是复刻 Observable 的 D3 force-directed graph 示例，但不使用 `d3-force`，也不使用 `d3-quadtree`。

参考目标：

https://observablehq.com/@d3/force-directed-graph/2

## 项目目标

本项目用于科研训练和算法实现练习，重点不是调用现成的 D3 force simulation，而是自己实现力导向布局的核心过程：

- 自定义 force simulation；
- 自定义 link spring force；
- 自定义 charge / repulsion force；
- 自定义 center force；
- alpha cooling；
- velocity decay；
- drag interaction；
- 自定义 Barnes-Hut quadtree；
- Canvas 2D 渲染；
- 100 节点、1千节点、1万节点测试模式。

## 作业限制

本项目遵守以下限制：

- 不使用 `d3-force`；
- 不调用 `d3.forceSimulation`；
- 不调用 `d3.forceManyBody`；
- 不调用 `d3.forceLink`；
- 不调用任何 `d3.force` API；
- 不使用 `d3-quadtree`；
- Barnes-Hut quadtree 由项目代码自行实现；
- 目前不使用 Web Worker。

## 已实现功能

- Canvas 2D renderer；
- 随机图生成；
- 100 节点、1千节点、1万节点模式切换；
- Barnes-Hut 模式默认启用；
- 两两计算 pairwise 模式保留为小图 debug 选项；
- 边的弹簧力 link spring force；
- 节点间排斥力 charge / repulsion force；
- 中心吸引力 center force；
- alpha cooling；
- velocity decay；
- 鼠标滚轮缩放；
- 拖动画布平移；
- 拖拽节点并临时固定 `fx` / `fy`；
- hover tooltip；
- 性能指标面板；
- 复制性能报告；
- `window.__forceGraphMetrics` 调试接口；
- 1万节点稳定后自动 paused；
- paused 状态下 dirty render，避免持续重绘。

## 算法说明

每个节点保存：

- `id`
- `group`
- `x`
- `y`
- `vx`
- `vy`
- 可选 `fx`
- 可选 `fy`

每个 simulation tick 大致执行：

1. 计算 link spring force，让连接的节点趋向目标距离；
2. 计算 charge / repulsion force，让节点互相排斥；
3. 计算 center force，让整体图形靠近画布中心；
4. 应用 velocity decay，衰减速度；
5. 根据速度更新节点位置；
6. 更新 alpha，让布局逐渐冷却；
7. alpha 降到阈值后进入 paused 状态。

拖拽节点时，节点会临时设置 `fx` / `fy` 固定在鼠标位置，并 reheat simulation。释放后取消固定，让节点重新参与布局。

## Barnes-Hut 优化

直接两两计算排斥力是 O(n²)。在 1万节点下，这会非常慢。

因此项目实现了自定义 Barnes-Hut quadtree：

- 每个 cell 保存边界 `x0, y0, x1, y1`；
- 每个 cell 可以有四个 children；
- 叶子 cell 保存对应节点下标；
- 每个 cell 自底向上计算 `mass`；
- 每个 cell 自底向上计算 center of mass；
- 对远处 cell 使用整体近似，而不是访问其中每个节点。

Barnes-Hut 的核心判断条件是：

```text
cellWidth / distance < theta
```

如果满足条件，就把这个 cell 当作一个整体质量点来计算排斥力；否则继续访问子 cell。

项目没有使用 `d3-quadtree`。

## 性能策略

为了支持 1千节点和 1万节点，本项目采用这些策略：

- 使用 Canvas 而不是 SVG，避免创建大量 DOM 节点；
- 大图默认使用 Barnes-Hut，而不是 O(n²) pairwise；
- 1万节点使用 performance profile；
- 1万节点下使用更大的 `theta`，提高近似程度；
- 使用 `distanceMax` 限制排斥力最大作用距离；
- 使用更高的 `alphaMin`，让大图更快进入稳定状态；
- alpha 冷却后自动 paused，不再执行昂贵 tick；
- paused 状态下使用 dirty render，只在 pan、zoom、hover、drag、resize 或配置变化时重绘；
- 性能面板低频更新，避免 UI 本身造成额外压力。

## 如何运行

安装依赖：

```bash
npm install
```

启动开发服务器：

```bash
npm run dev
```

打开：

```text
http://127.0.0.1:5173/
```

构建生产版本：

```bash
npm run build
```

## 如何验证限制

可以搜索源码和依赖文件：

```text
d3-force
forceSimulation
forceManyBody
forceLink
d3.force
d3-quadtree
```

这些词可能会出现在 README 或 AGENTS.md 的限制说明中，但不应该作为依赖或功能代码 API 调用出现在 `package.json`、`package-lock.json`、`src/` 等文件里。

## 性能指标

页面默认显示一行简短指标：

- 节点；
- 帧率；
- 布局计算；
- 绘制；
- 冷却值；
- simulation 状态。

点击“显示性能详情”可以查看 rolling stats：

- FPS 平均 / 最低 / P95；
- tick 平均 / P95 / 最大；
- render 平均 / P95 / 最大；
- dropped frames；
- 当前图规模；
- charge mode；
- profile；
- theta；
- distanceMax；
- tick skip；
- last render reason。

也可以在控制台调用：

```js
window.__forceGraphMetrics.getReport()
window.__forceGraphMetrics.getSnapshot()
window.__forceGraphMetrics.reset()
window.__forceGraphMetrics.getCurrentConfig()
```

## 当前限制

- 1万节点初始 cooling 阶段仍然有计算压力；
- 稳定后通过 paused 和 dirty render 保持交互可用；
- hover 命中检测仍然比较简单，后续可以加入空间索引；
- simulation 仍然运行在主线程；
- 当前重点是证明自定义 force layout 和 Barnes-Hut 优化，不是完整工业级图引擎。

## 未来改进

- Move simulation to a Web Worker；
- 使用 typed arrays 存储节点和边，提高内存和计算效率；
- 为 hover / drag hit testing 添加空间索引；
- 支持真实数据集导入；
- 增加更多 layout 参数控制；
- 增加自动化浏览器性能测试。

## 汇报要点

本项目从零实现了一个力导向图布局系统。它没有使用 `d3-force`，而是自己实现 link spring force、charge force、center force、alpha cooling、velocity decay 和 drag reheat。

小图可以使用 O(n²) 两两排斥力进行 debug；大图默认使用自定义 Barnes-Hut quadtree，把远处节点群近似成一个 center of mass，从而降低计算量。

1万节点模式仍然在初始布局阶段有压力，但通过 Canvas 渲染、Barnes-Hut、performance profile、alpha paused 和 dirty render，可以在稳定后保持可交互。下一步最值得做的优化是把 simulation 移到 Web Worker。
