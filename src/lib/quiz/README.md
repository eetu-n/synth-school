# Quiz Framework (`src/lib/quiz`)

Composable quiz logic and Svelte components sharing a single parent shell ([`Quiz.svelte`](../components/quiz/Quiz.svelte)).

- `types.ts`: Domain types (`QuizAudioMode`, `QuizOption`, `ParameterSpec`, `ToleranceMode`, `MatchEvaluation`).
- `matching.ts`: Pure matching and quiz utilities (`matchParameter`, `evaluateParameters`, `shuffleItems`, `optionLabel`, `randomBetween`).

UI components in `src/lib/components/quiz/`:
- `Quiz.svelte`: Shared two-pane quiz shell handling `AudioOverlay`, silent-sink vs. audible routing, feedback placement, and `next` gating.
- `MultipleChoice.svelte`: Composes `Quiz.svelte` for single or multi-question (`QuizOption[][]`) text/chart, audible, and silent-analyzer comparisons.
- `ParameterMatchQuiz.svelte`: Composes `Quiz.svelte` for tolerance-based parameter matching.
- `FilterCompareQuiz.svelte`, `SignalCompareQuiz.svelte`, `SynthMatchQuiz.svelte`: Lesson presets over `MultipleChoice.svelte` and `ParameterMatchQuiz.svelte`.
