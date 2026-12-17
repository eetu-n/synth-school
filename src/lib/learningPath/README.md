# Learning Path (`src/lib/learningPath`)

Interactive curriculum path and droopy patch cable system with drag-and-drop patching, spring physics, and responsive layouts.

- `types.ts`: Domain types for module nodes, oriented ports, patch maps, and plug poses.
- `geometry.ts`: Shared card, jack, and plug dimension constants.
- `patchGraph.ts`: Pure graph connection validation, connectable-target queries, and unlocking traversal.
- `rackLayout.ts`: Responsive horizontal (`x`) and vertical (`y`) layout positioning, port geometry, and scrollable multi-node phase bands on vertical layouts.
- `plugInsertion.ts`: Pure port-local snap, rear-blocking hysteresis, and detent insertion math.
- `cableGeometry.ts`: Unified plug pose, Bézier cable curve calculation, retraction animation, and `dt`-normalized 2D spring animation.
- `rackController.svelte.ts`: Patch graph state, cable drag/snap/retract lifecycle, and pointer dispatch.
- `rackViewport.svelte.ts`: Container measurements, responsive layout, per-phase horizontal scrolling on vertical layouts, panning, pointer capture, and progress-aligned mobile scroll sync/climb animations, owned by the controller.
- `effects/insertionFeedback.svelte.ts`: Threshold-latched one-shot burst and chassis-kick state for insertion feedback, owned by the controller.
- `effects/moduleUnlockAnimation.ts`: Keyframe builders, timing constants, and mote generation for module unlock and kick animations.

UI components live in `src/lib/components/learningPath/` (`ModularRack.svelte`, `SynthModuleNode.svelte`, `ModulePowerLed.svelte`, `PatchCable.svelte`, `TsJack.svelte`, `TsPlug.svelte`), with insertion and unlock visual effects in `src/lib/components/learningPath/effects/` (`JackHalo.svelte`, `ModuleUnlockEffects.svelte`, `PatchBurstEffects.svelte`, `RackGridRipple.svelte`), driven by `controller.feedback.activeBursts`. Reduced-motion checks go through `$lib/utils/reducedMotion`.
