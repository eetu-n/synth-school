# Curriculum (`src/lib/curriculum`)

Course manifests, module definitions, student progress persistence, and lesson sequencing:

- `lessons.ts`: Central registry of curriculum `ModuleNode` entries, learning phases, declared connections, and helpers mapping routes from `virtual:curriculum-manifest` to modules.
- `lessonNavigation.ts`: Route path normalization and sibling lesson navigation (`resolveLessonNavigation`).
- `progress.svelte.ts`: Reactive `localStorage`-backed student progress store tracking visited lessons, completed quizzes, module completion, last completed module / pending completion reveal state, and persisted modular rack patches.
- `vite-plugin-curriculum.ts` (repo root): Build-time Vite plugin emitting `virtual:curriculum-manifest` with sorted lesson routes and automatically discovered quiz routes (any lesson page transitively importing `Quiz.svelte`).
