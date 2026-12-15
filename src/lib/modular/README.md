# Modular Learning Path (`src/lib/modular`)

Interactive module graph and droopy patch cable system with drag-and-drop patching, spring physics, and responsive layouts.

- `types.ts`: Domain types for module nodes, oriented ports, patch maps, and plug poses.
- `geometry.ts`: Shared card, jack, and plug dimension constants.
- `patchGraph.ts`: Pure graph connection validation, connectable-target queries, and unlocking traversal.
- `rackLayout.ts`: Responsive horizontal (`x`) and vertical (`y`) layout positioning, port geometry, and scrollable multi-node phase bands on vertical layouts.
- `plugInsertion.ts`: Pure port-local snap, rear-blocking hysteresis, and detent insertion math.
- `cableGeometry.ts`: Unified plug pose, Bézier cable curve calculation, retraction animation, and `dt`-normalized 2D spring animation.
- `rackController.svelte.ts`: Patch graph state, cable drag/snap/retract lifecycle, and pointer dispatch.
- `rackViewport.svelte.ts`: Container measurements, responsive layout, per-phase horizontal scrolling on vertical layouts, panning, pointer capture, and progress-aligned mobile scroll sync/climb animations, owned by the controller.
- `insertionFeedback.svelte.ts`: Threshold-latched one-shot burst and chassis-kick state for insertion feedback, owned by the controller.
- `moduleUnlockAnimation.ts`: Keyframe builders, timing constants, and mote generation for module unlock and kick animations.

UI components live in `src/lib/components/modular/` (`ModularRack.svelte`, `SynthModuleNode.svelte`, `ModuleUnlockEffects.svelte`, `ModulePowerLed.svelte`, `PatchCable.svelte`, `TsJack.svelte`, `JackHalo.svelte`, `TsPlug.svelte`). Insertion feedback effects are rendered by `PatchBurstEffects.svelte` (SVG bursts at the jack) and `RackGridRipple.svelte` (grid dot ripple), both driven by `controller.feedback.activeBursts`. Reduced-motion checks go through `$lib/utils/reducedMotion`.
