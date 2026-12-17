# Quiz Framework (`src/lib/quiz`)

Composable quiz logic and Svelte components sharing a single parent shell ([`Quiz.svelte`](../components/quiz/Quiz.svelte)).

- `types.ts`: Domain types (`QuizAudioMode`, `QuizOption`, `ParameterSpec`, `ToleranceMode`, `MatchEvaluation`, `ComparisonSpec`, and shared quiz prop/context types).
- `matching.ts`: Pure matching and quiz utilities (`matchParameter`, `evaluateParameters`, `computeRoundDifficulty`, `difficultyToleranceScale`, `scaleParameterSpecs`, `shuffleItems`, `optionLabel`, `randomBetween`).
- `roundGenerator.ts`: Declarative multi-round comparison and parameter-target sampling helpers (`createComparisonRoundGenerator`, `sampleParameterTarget`).

UI components in `src/lib/components/quiz/`:
- `Quiz.svelte`: Shared quiz shell defaulting to a single-column layout with optional `layout="split"` (`VSplitDiv`), handling `AudioOverlay`, silent-sink vs. audible routing, default audio output context, feedback placement, and `next` gating.
- `MultipleChoice.svelte`: Composes `Quiz.svelte` for static or generated multi-round (`options` or `generateRound`, `questionCount`, `requireStreak`, `allowMoreQuestions`, `progressiveDifficulty`) comparisons.
- `AudioCompareQuiz.svelte`: Composes `MultipleChoice.svelte` with mutually exclusive option auditioning (`GateButton` / `Toggle`) and a single shared audio chain.
- `ParameterMatchQuiz.svelte`: Composes `Quiz.svelte` for single or multi-round/streak (`questionCount`, `requireStreak`, `allowMoreQuestions`, `progressiveDifficulty`) tolerance-based parameter matching.
- `QuizCorrectOverlay.svelte`, `QuizHeadingIndicator.svelte`, `QuizRoundSlide.svelte`, `CorrectBadgePop.svelte`: Dedicated feedback effect components providing center-screen confetti bursts, heading advance highlight, option slide-in transitions, and animated check badges on correct answers.
- `FilterCompareQuiz.svelte`, `FilterMatchQuiz.svelte`, `SignalCompareQuiz.svelte`, `SynthMatchQuiz.svelte`, `WaveformQuiz.svelte`: Lesson presets over `AudioCompareQuiz.svelte`, `MultipleChoice.svelte`, and `ParameterMatchQuiz.svelte` (`FilterCompareQuiz` supports declarative `random` comparison specs; `FilterMatchQuiz` matches filter parameters over white noise; `WaveformQuiz` plays a random melody on a sampled oscillator waveform with optional `Scope`/`Frequency` charts).
