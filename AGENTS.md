# Force-directed Graph Layout - Agent Notes

## Project Summary

This project aims to recreate the behavior and visual result of the Observable D3 force-directed graph example:

https://observablehq.com/@d3/force-directed-graph/2

The implementation must not rely on D3's force simulation internals. The force-directed layout algorithm is a project deliverable and must be implemented manually.

## Initial Project State

- The workspace currently has no application source files.
- No `package.json`, TypeScript, Vite, Canvas, or rendering configuration is present yet.
- No dependency usage of `d3-force` was found.
- No existing calls to `d3.forceSimulation`, `d3.forceManyBody`, `d3.forceLink`, or other D3 force APIs were found.
- Because the current workspace is empty, the next step should be to create a minimal Vite + TypeScript + Canvas project scaffold before implementing the force simulation.

## Hard Restrictions

Do not use any of the following:

- `d3-force`
- `d3.forceSimulation`
- `d3.forceManyBody`
- `d3.forceLink`
- Any API from the D3 force module

If Barnes-Hut optimization is implemented later, also do not use:

- `d3-quadtree`

The simulation and layout algorithm must be implemented in this codebase.

## Required Algorithm Components

The custom force-directed simulation must include at least:

- Link spring force for graph edges
- Charge / repulsion force between nodes
- Center force that attracts the graph toward the viewport center
- Alpha cooling
- Velocity decay
- Drag interaction that supports pinning or temporarily fixing node positions while dragging

## Recommended Architecture

- Use TypeScript.
- Use Canvas for rendering rather than SVG, especially for large graphs.
- Keep simulation logic independent from rendering logic.
- Represent graph data with explicit node and link types.
- Keep force implementations modular so link, charge, center, cooling, and velocity decay can be tested independently.
- Design the simulation API so it can later move into a Web Worker with minimal changes.
- Plan for Barnes-Hut optimization using a custom quadtree implementation, not `d3-quadtree`.
- Avoid adding D3 force-related dependencies even indirectly.

## Performance Goals

- Around 1,000 nodes should remain smoothly interactive.
- Around 10,000 nodes should remain usable and must not obviously freeze the page.
- The first simple implementation may use direct pairwise repulsion for correctness, but the architecture should leave room for Barnes-Hut optimization.
- Rendering should avoid unnecessary allocations inside animation frames.

## Suggested Implementation Milestones

1. Scaffold a minimal TypeScript + Vite app.
2. Add Canvas rendering with static graph data and resize handling.
3. Define graph node/link/simulation types.
4. Implement a minimal custom simulation loop with center force and velocity decay.
5. Add link spring force.
6. Add direct pairwise charge / repulsion force.
7. Add alpha cooling and restart behavior.
8. Add drag interaction.
9. Add performance instrumentation.
10. Add custom Barnes-Hut quadtree optimization.
11. Move simulation work into a Web Worker if needed for 10k-node usability.

## Acceptance Criteria

- The application visually resembles the Observable D3 force-directed graph example.
- The implementation does not import or call `d3-force` or any D3 force API.
- The simulation behavior comes from local code.
- Dragging nodes updates the simulation interactively.
- The graph recenters naturally through a center force.
- Link distance, repulsion strength, alpha cooling, and velocity decay are configurable.
- The codebase can handle 1k nodes smoothly and 10k nodes without obvious lockups.
- Future contributors can verify the restriction by searching for:
  - `d3-force`
  - `forceSimulation`
  - `forceManyBody`
  - `forceLink`
  - `d3.force`
  - `d3-quadtree`

## Contributor Guidance

- Do not implement shortcuts that delegate layout behavior to D3 force modules.
- Prefer small, reviewable changes.
- Keep rendering, input interaction, and simulation concerns separated.
- Add tests or focused verification for simulation math when behavior becomes non-trivial.
- Before adding dependencies, check whether they violate the force-layout restrictions.
- After completing each milestone, if `npm run build`, `npm run lint`, or `npm test` exists, run the available checks and report the results.
