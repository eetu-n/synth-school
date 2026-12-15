<script lang="ts">
    import { untrack } from "svelte";
    import CorrectBadgePop from "$lib/components/quiz/CorrectBadgePop.svelte";
    import Quiz from "$lib/components/quiz/Quiz.svelte";
    import {
        computeRoundDifficulty,
        evaluateParameters,
        scaleParameterSpecs
    } from "$lib/quiz/matching";
    import type { MatchEvaluation, ParameterMatchQuizProps } from "$lib/quiz/types";

    let {
        question,
        parameters,
        actuals,
        example,
        controls,
        showDirectionHints = false,
        questionCount = 1,
        requireStreak = false,
        allowMoreQuestions = false,
        progressiveDifficulty = true,
        currentRound = $bindable(0),
        layout = "split",
        audioMode = "both",
        audioOverlay,
        prev,
        next,
        onCorrect,
        onIncorrect,
        onRoundChange
    }: ParameterMatchQuizProps = $props();

    const targetCount = $derived(Math.max(1, Math.floor(questionCount)));
    const isStreakMode = $derived(Boolean(requireStreak && targetCount > 1));

    let extraRounds = $state(0);
    let streak = $state(0);
    let allCompleted = $state(false);
    let evaluation = $state<MatchEvaluation | null>(null);
    let correctSeq = $state(0);
    let advanceSeq = $state(0);

    const currentDifficulty = $derived(
        computeRoundDifficulty(
            isStreakMode ? streak : currentRound,
            targetCount,
            progressiveDifficulty
        )
    );
    const effectiveParameters = $derived(scaleParameterSpecs(parameters, currentDifficulty));

    const totalRounds = $derived(targetCount + extraRounds);
    const hasMoreRounds = $derived(isStreakMode ? !allCompleted : currentRound < totalRounds - 1);
    const leftHeading = $derived(
        isStreakMode
            ? `Streak ${streak} / ${targetCount}`
            : totalRounds > 1
              ? `Question ${currentRound + 1} / ${totalRounds}`
              : "Example"
    );

    $effect(() => {
        void targetCount;
        void isStreakMode;
        void progressiveDifficulty;
        untrack(() => {
            extraRounds = 0;
            streak = 0;
            allCompleted = false;
            evaluation = null;
            correctSeq = 0;
            advanceSeq = 0;
            currentRound = 0;
        });
    });

    function checkMatch() {
        const result = evaluateParameters(effectiveParameters, actuals);
        if (result.passed) {
            correctSeq += 1;
            evaluation = result;
            if (isStreakMode) {
                streak += 1;
                if (streak < targetCount) {
                    advanceSeq += 1;
                    currentRound += 1;
                    onRoundChange?.(
                        currentRound,
                        computeRoundDifficulty(streak, targetCount, progressiveDifficulty)
                    );
                    return;
                }
                if (!allCompleted) {
                    allCompleted = true;
                    onCorrect?.();
                }
            } else if (hasMoreRounds) {
                advanceSeq += 1;
                currentRound += 1;
                onRoundChange?.(
                    currentRound,
                    computeRoundDifficulty(currentRound, targetCount, progressiveDifficulty)
                );
            } else {
                if (!allCompleted) {
                    allCompleted = true;
                    onCorrect?.();
                }
            }
        } else {
            evaluation = result;
            if (isStreakMode) {
                streak = 0;
            }
            onIncorrect?.(result);
        }
    }

    function addMoreQuestion() {
        extraRounds += 1;
        advanceSeq += 1;
        evaluation = null;
        currentRound += 1;
        onRoundChange?.(
            currentRound,
            computeRoundDifficulty(
                isStreakMode ? streak : currentRound,
                targetCount,
                progressiveDifficulty
            )
        );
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
            {#if evaluation.passed}
                <ul class="text-xs mt-2 flex flex-wrap gap-x-6 gap-y-1 opacity-85">
                    {#each evaluation.results as item (item.key)}
                        <li>
                            <span class="font-semibold">{item.label}:</span>
                            <span class="font-mono">{item.targetDisplay}</span>
                            <span class="opacity-75">(your guess: <span class="font-mono">{item.actualDisplay}</span>)</span>
                        </li>
                    {/each}
                </ul>
            {:else}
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

{#snippet renderActions({ nextHref }: { nextHref: string | null })}
    <div class="flex items-center gap-4">
        {#if evaluation?.passed && !hasMoreRounds && allowMoreQuestions}
            <button
                type="button"
                onclick={addMoreQuestion}
                class="btn border-2 border-border px-6 md:px-8 py-3 rounded-xl font-bold hover:bg-base-200 transition-all hover:shadow-md active:scale-95 text-sm md:text-base whitespace-nowrap"
            >
                More Questions
            </button>
        {/if}

        {#if evaluation?.passed && !hasMoreRounds && nextHref}
            <a
                href={nextHref}
                class="inline-flex items-center justify-center px-8 md:px-12 py-3 bg-primary text-white rounded-xl font-bold shadow-lg hover:bg-primary-variant hover:shadow-xl hover:no-underline transition-all active:scale-95 text-base md:text-lg whitespace-nowrap"
            >
                Continue Lesson
            </a>
        {:else}
            <button
                type="button"
                onclick={checkMatch}
                class="btn btn-primary px-12"
            >
                Check Match
            </button>
        {/if}
    </div>
{/snippet}

<Quiz
    {question}
    {layout}
    {audioMode}
    {audioOverlay}
    {leftHeading}
    rightHeading="Controls"
    leftTabTitle="Example"
    rightTabTitle="Controls"
    passed={allCompleted}
    {correctSeq}
    {advanceSeq}
    {prev}
    {next}
    leftExtra={example}
    body={controls}
    feedback={feedbackBlock}
    actions={renderActions}
/>
