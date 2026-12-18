# Synth School

An interactive web-based synthesizer education platform built with SvelteKit, Svelte 5, native Web Audio, Faust WebAssembly DSP, and Tailwind CSS.

## Architecture & Project Structure

- **`src/lib/audio/`**: Core audio engine (native Web Audio nodes by default, with Faust WebAssembly for specialized DSP such as aliasing demos).
  - `dsp/`: Faust DSP source scripts compiled to WebAssembly.
  - `framework/`: Audio graph abstractions, parameter helpers, and lifecycle management (see [`src/lib/audio/framework/README.md`](src/lib/audio/framework/README.md)).
  - `nodes/`: Native Web Audio building-block nodes and filter analysis utilities (see [`src/lib/audio/nodes/README.md`](src/lib/audio/nodes/README.md)).
  - `abc.ts`, `melodies/`, `sequencer.ts`: ABC notation parser, `.abc` melody files, and Web Audio timeline scheduler.
- **`src/lib/learningPath/`**: Interactive curriculum learning path and patch cable system (see [`src/lib/learningPath/README.md`](src/lib/learningPath/README.md)).
- **`src/lib/modular/`**: Node-based modular synthesizer patch model, `@xyflow/svelte` adapter, and Svelte 5 markup exporter (see [`src/lib/modular/README.md`](src/lib/modular/README.md)).
- **`src/lib/quiz/`**: Composable quiz logic and parameter-matching helpers (see [`src/lib/quiz/README.md`](src/lib/quiz/README.md)).
- **`src/lib/curriculum/`**: Course manifests, module sequencing, and lesson metadata.
- **`src/lib/utils/`**: Shared reactive theme/DPR state, Chart.js setup, and aliasing utilities.
- **`src/lib/components/`**:
  - `audio/`: Synthesizer demo components and instruments.
  - `modular/`: Node-based modular synthesizer canvas, registry-driven module nodes, and live Svelte audio runtime.
  - `quiz/`: Composable quiz components built on `Quiz.svelte` (`MultipleChoice`, `AudioCompareQuiz`, `ParameterMatchQuiz`, presets).
  - `ui/`: Reusable controls, layout containers, and visualizers (see [`src/lib/components/ui/viz/README.md`](src/lib/components/ui/viz/README.md)).
- **`src/routes/`**: Lesson routes, interactive tutorials, and the `/sandbox` modular synthesizer route.

## Development

The project includes a `shell.nix` providing required tools (`bun`, `faust`).

```bash
# Start development server
nix-shell --run "bun dev"

# Typecheck and Svelte check
nix-shell --run "bun check"

# Build production bundle
nix-shell --run "bun run build"
```
