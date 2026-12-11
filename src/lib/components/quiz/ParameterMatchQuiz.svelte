<script lang="ts">
    import CorrectBadgePop from "$lib/components/quiz/CorrectBadgePop.svelte";
    import Quiz from "$lib/components/quiz/Quiz.svelte";
    import { evaluateParameters } from "$lib/quiz/matching";
    import type { MatchEvaluation, ParameterMatchQuizProps } from "$lib/quiz/types";

    let {
        question,
        parameters,
        actuals,
        example,
        controls,
        showDirectionHints = false,
        layout = "split",
        audioMode = "both",
        audioOverlay,
        prev,
        next,
        onCorrect,
        onIncorrect
    }: ParameterMatchQuizProps = $props();

    let evaluation = $state<MatchEvaluation | null>(null);
    let correctSeq = $state(0);

    function checkMatch() {
        const result = evaluateParameters(parameters, actuals);
        evaluation = result;
        if (result.passed) {
            correctSeq += 1;
            onCorrect?.();
        } else {
            onIncorrect?.(result);
        }
    }
</script>

{#snippet feedbackBlock()}
    {#if evaluation}
        <div
            class="p-4 rounded-xl border-2 transition-all
                {evaluation.passed ? 'border-green-500 bg-green-500/10' : 'border-red-500 bg-red-500/10'}"
        >
            <div class="flex items-center gap-2.5">
                {#if evaluation.passed}
                    <div class="relative w-6 h-6 rounded-full bg-green-500 flex items-center justify-center flex-shrink-0">
                        <CorrectBadgePop active={true} seq={correctSeq} />
                    </div>
                {/if}
                <h4 class="font-bold {evaluation.passed ? 'text-green-600' : 'text-red-600'}">
                    {evaluation.passed ? "Correct" : "Incorrect"}
                </h4>
            </div>
            {#if !evaluation.passed}
                <ul class="text-xs mt-2 grid grid-cols-2 gap-x-4 gap-y-1 list-disc list-inside opacity-80">
                    {#each evaluation.results.filter((r) => !r.passed) as item (item.key)}
                        <li>
                            {item.label}{#if showDirectionHints && (item.direction === "low" || item.direction === "high")} ({item.direction === "low" ? "too low" : "too high"}){/if}
                        </li>
                    {/each}
                </ul>
            {/if}
        </div>
    {/if}
{/snippet}

{#snippet renderActions()}
    <button
        type="button"
        onclick={checkMatch}
        class="btn btn-primary px-12"
    >
        Check Match
    </button>
{/snippet}

<Quiz
    {question}
    {layout}
    {audioMode}
    {audioOverlay}
    leftHeading="Example"
    rightHeading="Controls"
    leftTabTitle="Example"
    rightTabTitle="Controls"
    passed={evaluation?.passed ?? false}
    {correctSeq}
    {prev}
    {next}
    leftExtra={example}
    body={controls}
    feedback={feedbackBlock}
    actions={renderActions}
/>
