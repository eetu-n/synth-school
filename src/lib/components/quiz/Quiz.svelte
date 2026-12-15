<script lang="ts">
    import type { Snippet } from "svelte";
    import { page } from "$app/stores";
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import { setAudioOutput } from "$lib/audio/framework/audioOutputContext";
    import { audioState } from "$lib/audio/framework/audioState.svelte";
    import { useSilentSink } from "$lib/audio/framework/useSilentSink.svelte";
    import AudioOverlay from "$lib/components/ui/layout/AudioOverlay.svelte";
    import LessonNavigation from "$lib/components/ui/layout/LessonNavigation.svelte";
    import VSplitDiv from "$lib/components/ui/layout/VSplitDiv.svelte";
    import QuizCorrectOverlay from "$lib/components/quiz/QuizCorrectOverlay.svelte";
    import QuizHeadingIndicator from "$lib/components/quiz/QuizHeadingIndicator.svelte";
    import { normalizeLessonPath, resolveLessonNavigation } from "$lib/curriculum/lessonNavigation";
    import { studentProgress } from "$lib/curriculum/progress.svelte";
    import { getDevMode } from "$lib/utils/devMode.svelte";
    import type {
        QuizAudioContext,
        QuizAudioMode,
        QuizAudioOverlayMode,
        QuizLayout,
        QuizQuestionContent
    } from "$lib/quiz/types";

    interface Props {
        question: QuizQuestionContent;
        layout?: QuizLayout;
        audioMode?: QuizAudioMode;
        audioOverlay?: QuizAudioOverlayMode;
        leftHeading?: string;
        rightHeading?: string;
        leftTabTitle?: string;
        rightTabTitle?: string;
        passed?: boolean;
        correctSeq?: number;
        advanceSeq?: number;
        prev?: string | null;
        next?: string | null;
        leftExtra?: Snippet<[QuizAudioContext]>;
        body: Snippet<[QuizAudioContext]>;
        feedback?: Snippet;
        actions: Snippet<[{ nextHref: string | null; isLast: boolean }]>;
    }

    let {
        question,
        layout = "single",
        audioMode = "none",
        audioOverlay,
        leftHeading = "Knowledge Check",
        rightHeading,
        leftTabTitle = "Question",
        rightTabTitle = "Answer",
        passed = false,
        correctSeq = 0,
        advanceSeq = 0,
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
    const wrapWhole = $derived(resolvedOverlay === "both" || resolvedOverlay === true);
    const wrapLeft = $derived(resolvedOverlay === "left");
    const wrapRight = $derived(resolvedOverlay === "right");

    const devMode = getDevMode();
    const quizPath = $derived(normalizeLessonPath($page.url.pathname));
    const previouslyCompleted = $derived(studentProgress.isQuizCompleted(quizPath));
    const canAdvance = $derived(passed || previouslyCompleted || devMode.unlocked);
    const nav = $derived(resolveLessonNavigation($page.url.pathname, prev, canAdvance ? next : null));
    const nextClass = $derived(
        passed ? "animate-bounce-horizontal text-primary hover:bg-primary/10" : ""
    );

    $effect(() => {
        if (passed) {
            studentProgress.markQuizCompleted(quizPath);
        }
    });
</script>

{#snippet leftSideSnippet()}
    <div class="flex flex-col gap-6 flex-1 min-h-0">
        {#if leftHeading}
            <QuizHeadingIndicator heading={leftHeading} {advanceSeq} {correctSeq} {passed} />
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
            {@render actions({ nextHref: nav.next, isLast: nav.isLast })}
        </div>
    </div>
{/snippet}

{#snippet singleWorkspace()}
    <div class="flex-1 min-h-0 flex flex-col gap-4">
        <div class="flex-1 min-h-0 flex flex-col">
            {@render body({ outputNode, silentOutputNode })}
        </div>

        {#if feedback}
            <div class="w-full flex-shrink-0">
                {@render feedback()}
            </div>
        {/if}

        <div class="flex items-center justify-end gap-4 md:gap-8 flex-shrink-0 pt-3 border-t border-border/30">
            {@render actions({ nextHref: nav.next, isLast: nav.isLast })}
        </div>
    </div>
{/snippet}

{#snippet singleContent()}
    <div class="flex-1 min-h-0 flex flex-col max-w-4xl w-full mx-auto px-5 sm:px-16 py-4 gap-4">
        <div class="flex flex-col gap-2 flex-shrink-0">
            {#if leftHeading}
                <QuizHeadingIndicator heading={leftHeading} {advanceSeq} {correctSeq} {passed} />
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
                    {#if wrapLeft}
                        <AudioOverlay>
                            {@render leftExtra({ outputNode, silentOutputNode })}
                        </AudioOverlay>
                    {:else}
                        {@render leftExtra({ outputNode, silentOutputNode })}
                    {/if}
                </div>
            {/if}
        </div>

        {#if wrapRight}
            <div class="flex-1 min-h-0 rounded-2xl overflow-hidden flex flex-col">
                <AudioOverlay>
                    {@render singleWorkspace()}
                </AudioOverlay>
            </div>
        {:else}
            {@render singleWorkspace()}
        {/if}

        {#if nav.prev || nav.next}
            <div class="sm:hidden flex-shrink-0 border-t border-border/30">
                <LessonNavigation prev={nav.prev} next={nav.next} isLast={nav.isLast} {nextClass} class="py-2" />
            </div>
        {/if}
    </div>
{/snippet}

{#if layout === "split"}
    <VSplitDiv
        leftSide={leftSideSnippet}
        rightSide={rightSideSnippet}
        audioOverlay={resolvedOverlay}
        {prev}
        next={canAdvance ? next : null}
        {leftTabTitle}
        {rightTabTitle}
        {nextClass}
    />
{:else}
    <div class="relative flex-1 min-h-0 w-full h-full flex flex-col bg-background overflow-hidden">
        {#if wrapWhole}
            <AudioOverlay>
                {@render singleContent()}
            </AudioOverlay>
        {:else}
            {@render singleContent()}
        {/if}

        {#if nav.prev || nav.next}
            <div class="hidden sm:block pointer-events-none absolute inset-x-0 bottom-0 px-3 pb-3 z-20">
                <LessonNavigation prev={nav.prev} next={nav.next} isLast={nav.isLast} compact {nextClass} class="py-0" />
            </div>
        {/if}
    </div>
{/if}

<QuizCorrectOverlay seq={correctSeq} completed={passed} />
