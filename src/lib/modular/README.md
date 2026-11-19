# Modular Learning Path (`src/lib/modular`)

Interactive module graph and droopy patch cable system with drag-and-drop patching, spring physics, and responsive layouts.

- `constants.ts`: Hardware geometry (jack/plug dimensions) and rack spacing constants.
- `types.ts`: Domain types for module nodes, oriented ports, patch maps, and plug poses.
- `patchGraph.ts`: Pure graph validation, output availability, unlocking, and next-target queries.
- `rackLayout.ts`: Responsive horizontal (`x`) and vertical (`y`) layout positioning and port geometry.
- `plugInsertion.ts`: Pure port-local snap, rear-blocking hysteresis, and detent insertion math.
- `cableGeometry.ts`: Unified plug pose, Bézier cable curve calculation, and `dt`-normalized 2D spring animation.
- `dragController.svelte.ts`: Reactive drag lifecycle, pointer capture, snap tweening, and native scroll sync.

UI components live in `src/lib/components/modular/` (`ModularRack.svelte`, `SynthModuleNode.svelte`, `PatchCable.svelte`, `TsJack.svelte`, `TsPlug.svelte`).
