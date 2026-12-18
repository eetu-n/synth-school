# Modular Synthesizer (`src/lib/modular`)

Domain model, graph validation, `@xyflow/svelte` adapter, and Svelte 5 code exporter for the free-patching modular synthesizer.

- `types.ts`: Schema types for modules, typed `audio` / `cv` / `gate` ports, parameter specs, and serializable `SynthPatch` graphs.
- `modules.ts`: Module registry (`MODULES`, `MODULE_LIST`) defining `osc`, `supersaw`, `noise`, `filter`, `vca`, `lfo`, `gate`, `midi`, `envelope`, `scope`, `frequency`, and `output` along with parameter normalization helpers.
- `graph.ts`: Connection validation (`canConnect`) allowing matching port kinds and `audio -> cv` routing while rejecting self-loops, duplicates, and directed audio/CV feedback cycles.
- `patchFlow.ts`: Bidirectional conversion between `SynthPatch` and `@xyflow/svelte` nodes and edges (`patchToFlow`, `flowToPatch`).
- `exportSvelte.ts`: Generates standalone Svelte 5 component markup (`patchToSvelte`) using native `$lib/components/audio/nodes/*` components.
- `storage.ts`: `localStorage` patch persistence (`loadStoredPatch`, `saveStoredPatch`, `clearStoredPatch`) with schema/graph sanitization.
- `sharePatch.ts`: Schema-indexed tuple compaction and URL `#patch=` fragment encoder/decoder (`encodePatch`, `decodePatch`) using adaptive `deflate-raw` and base64url.
- `defaultPatch.ts`: Initial playable subtractive patch (`DEFAULT_PATCH`) loaded on `/sandbox`.

UI components and the reactive Svelte-native audio runtime live in `src/lib/components/modular/` (`ModularSynth.svelte`, `PatchAudio.svelte`, `PatchModuleNode.svelte`, `PatchEdge.svelte`, `patchContext.ts`), rendered on `/sandbox`.
