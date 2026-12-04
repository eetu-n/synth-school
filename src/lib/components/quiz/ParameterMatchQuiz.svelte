<script lang="ts">
    import type { Snippet } from "svelte";
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import Quiz from "$lib/components/quiz/Quiz.svelte";
    import { evaluateParameters } from "$lib/quiz/matching";
    import type { MatchEvaluation, ParameterSpec, QuizAudioMode } from "$lib/quiz/types";

    type AudioOverlayMode = "neither" | "left" | "right" | "both" | "none" | boolean;

    interface SlotContext {
        outputNode: RoutedAudioNode<any> | null;
        silentOutputNode: RoutedAudioNode<any> | null;
    }

    interface Props {
        question: string | Snippet;
        parameters: readonly ParameterSpec<any>[];
        actuals: Record<string, unknown>;
        example: Snippet<[SlotContext]>;
        controls: Snippet<[SlotContext]>;
        showDirectionHints?: boolean;
        audioMode?: QuizAudioMode;
        audioOverlay?: AudioOverlayMode;
        prev?: string | null;
        next?: string | null;
        onCorrect?: () => void;
        onIncorrect?: (evaluation: MatchEvaluation) => void;
    }

    let {
        question,
        parameters,
        actuals,
        example,
        controls,
        showDirectionHints = false,
        audioMode = "both",
        audioOverlay,
        prev,
        next,
        onCorrect,
        onIncorrect
    }: Props = $props();

    let evaluation = $state<MatchEvaluation | null>(null);

    function checkMatch() {
        const result = evaluateParameters(parameters, actuals);
        evaluation = result;
        if (result.passed) {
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
            <h4 class="font-bold {evaluation.passed ? 'text-green-600' : 'text-red-600'}">
                {evaluation.passed ? "Correct" : "Incorrect"}
            </h4>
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
    {audioMode}
    {audioOverlay}
    leftHeading="Example"
    rightHeading="Controls"
    leftTabTitle="Example"
    rightTabTitle="Controls"
    passed={evaluation?.passed ?? false}
    {prev}
    {next}
    leftExtra={example}
    body={controls}
    feedback={feedbackBlock}
    actions={renderActions}
/>
