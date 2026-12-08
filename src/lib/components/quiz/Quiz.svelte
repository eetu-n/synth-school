<script lang="ts">
    import type { Snippet } from "svelte";
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import { setAudioOutput } from "$lib/audio/framework/audioOutputContext";
    import { audioState } from "$lib/audio/framework/audioState.svelte";
    import { useSilentSink } from "$lib/audio/framework/useSilentSink.svelte";
    import VSplitDiv from "$lib/components/ui/layout/VSplitDiv.svelte";
    import type {
        QuizAudioContext,
        QuizAudioMode,
        QuizAudioOverlayMode,
        QuizQuestionContent
    } from "$lib/quiz/types";

    interface Props {
        question: QuizQuestionContent;
        audioMode?: QuizAudioMode;
        audioOverlay?: QuizAudioOverlayMode;
        leftHeading?: string;
        rightHeading?: string;
        leftTabTitle?: string;
        rightTabTitle?: string;
        passed?: boolean;
        prev?: string | null;
        next?: string | null;
        leftExtra?: Snippet<[QuizAudioContext]>;
        body: Snippet<[QuizAudioContext]>;
        feedback?: Snippet;
        actions: Snippet;
    }

    let {
        question,
        audioMode = "none",
        audioOverlay,
        leftHeading = "Knowledge Check",
        rightHeading,
        leftTabTitle = "Question",
        rightTabTitle = "Answer",
        passed = false,
        prev,
        next,
        leftExtra,
        body,
        feedback,
        actions
    }: Props = $props();

    const silentSink = useSilentSink(
        "quiz_silent_sink",
        () => audioMode === "silent" || audioMode === "both"
    );

    let outputNode = $derived<RoutedAudioNode | null>(
        audioMode === "audible" || audioMode === "both" ? audioState.preMasterNode : null
    );
    let silentOutputNode = $derived<RoutedAudioNode | null>(silentSink.current);
    let defaultAudioOutput = $derived<RoutedAudioNode | null>(
        audioMode === "silent" ? silentOutputNode : outputNode
    );

    setAudioOutput(() => defaultAudioOutput);

    const defaultOverlay = $derived<QuizAudioOverlayMode>(
        audioMode === "both" ? "both" : audioMode === "none" ? "neither" : "right"
    );
    const resolvedOverlay = $derived(audioOverlay ?? defaultOverlay);
</script>

{#snippet leftSideSnippet()}
    <div class="flex flex-col gap-6 flex-1 min-h-0">
        {#if leftHeading}
            <div class="text-xs font-bold text-primary uppercase tracking-[0.2em] opacity-80 flex-shrink-0">
                {leftHeading}
            </div>
        {/if}

        <div class="text-xl xl:text-2xl font-semibold text-text-primary leading-tight">
            {#if typeof question === "string"}
                <span>{question}</span>
            {:else}
                {@render question()}
            {/if}
        </div>

        {#if leftExtra}
            <div class="w-full">
                {@render leftExtra({ outputNode, silentOutputNode })}
            </div>
        {/if}

        {#if feedback}
            <div class="hidden xl:block mt-auto w-full">
                {@render feedback()}
            </div>
        {/if}
    </div>
{/snippet}

{#snippet rightSideSnippet()}
    <div class="flex flex-col gap-6 flex-1 min-h-0">
        {#if rightHeading}
            <div class="text-xs font-bold text-secondary uppercase tracking-[0.2em] opacity-80 hidden xl:block flex-shrink-0">
                {rightHeading}
            </div>
        {/if}

        <div class="flex-1 min-h-0 flex flex-col">
            {@render body({ outputNode, silentOutputNode })}
        </div>

        {#if feedback}
            <div class="xl:hidden w-full flex-shrink-0">
                {@render feedback()}
            </div>
        {/if}

        <div class="flex items-center justify-end gap-4 md:gap-8 flex-shrink-0 pt-4 border-t border-border/30">
            {@render actions()}
        </div>
    </div>
{/snippet}

<VSplitDiv
    leftSide={leftSideSnippet}
    rightSide={rightSideSnippet}
    audioOverlay={resolvedOverlay}
    {prev}
    next={passed ? next : null}
    {leftTabTitle}
    {rightTabTitle}
    nextClass={passed ? "animate-bounce-horizontal text-primary hover:bg-primary/10" : ""}
/>
