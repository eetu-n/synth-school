<script lang="ts" generics="T = unknown">
    import { untrack } from "svelte";
    import Quiz from "$lib/components/quiz/Quiz.svelte";
    import { optionLabel, shuffleItems } from "$lib/quiz/matching";
    import type {
        GeneratedRound,
        MultipleChoiceOption,
        MultipleChoiceOptionsInput,
        MultipleChoiceProps,
        QuizAudioContext,
        QuizQuestionContent
    } from "$lib/quiz/types";

    interface NormalizedRound<TValue> {
        question?: QuizQuestionContent;
        options: MultipleChoiceOption<TValue>[];
    }

    // Normalize flat Option[] or nested Option[][] into normalized rounds so multi-round state handles both uniformly
    function normalizeStaticRounds<TValue>(
        input?: MultipleChoiceOptionsInput<TValue>
    ): NormalizedRound<TValue>[] {
        if (!input || input.length === 0) return [{ options: [] }];
        const roundList = Array.isArray(input[0])
            ? (input as MultipleChoiceOption<TValue>[][])
            : [input as MultipleChoiceOption<TValue>[]];
        return roundList.map((opts) => ({ options: opts }));
    }

    function normalizeGeneratedRound<TValue>(
        raw: MultipleChoiceOption<TValue>[] | GeneratedRound<TValue>
    ): NormalizedRound<TValue> {
        return Array.isArray(raw) ? { options: raw } : raw;
    }

    let {
        question = "",
        options,
        generateRound,
        questionCount = 1,
        requireStreak = false,
        allowMoreQuestions = false,
        optionView,
        extra,
        children,
        interactiveOptions = true,
        compactOptions = false,
        currentRound = $bindable(0),
        layout,
        audioMode = "none",
        audioOverlay,
        shuffleAnswers = true,
        prev,
        next,
        onCorrect,
        onIncorrect
    }: MultipleChoiceProps<T> = $props();

    let generatedRounds = $state<NormalizedRound<T>[]>([]);
    let generation = $state(0);

    const targetCount = $derived(Math.max(1, Math.floor(questionCount)));
    const isStreakMode = $derived(Boolean(generateRound && requireStreak));
    const staticRounds = $derived(normalizeStaticRounds(options));
    const rounds = $derived(generateRound ? generatedRounds : staticRounds);
    const totalRounds = $derived(rounds.length);
    const displayTotalRounds = $derived(
        generateRound && generatedRounds.length === 0 ? targetCount : totalRounds
    );

    let streak = $state(0);
    let allCompleted = $state(false);
    let orderedIds = $state<Array<string | number>>([]);
    let selectedId = $state<string | number | null>(null);
    let isSubmitted = $state(false);
    let isCorrectAnswer = $state(false);

    const staticQuizKey = $derived(
        staticRounds.map((r) => r.options.map((o) => o.id).join("\0")).join("\n")
    );

    $effect(() => {
        if (generateRound) return;
        void staticQuizKey;
        currentRound = 0;
        streak = 0;
        allCompleted = false;
    });

    $effect(() => {
        const gen = generateRound;
        const count = targetCount;
        const streakMode = isStreakMode;
        if (!gen) {
            untrack(() => {
                generatedRounds = [];
                streak = 0;
            });
            return;
        }
        untrack(() => {
            const initialCount = streakMode ? 1 : count;
            generatedRounds = Array.from({ length: initialCount }, (_, i) =>
                normalizeGeneratedRound(gen(i))
            );
            streak = 0;
            generation += 1;
            currentRound = 0;
            allCompleted = false;
        });
    });

    const currentOptions = $derived(rounds[currentRound]?.options ?? []);
    const hasMoreRounds = $derived(isStreakMode ? !allCompleted : currentRound < totalRounds - 1);
    const leftHeading = $derived(
        isStreakMode
            ? targetCount > 1
                ? `Streak ${streak} / ${targetCount}`
                : "Knowledge Check"
            : displayTotalRounds > 1
              ? `Question ${currentRound + 1} / ${displayTotalRounds}`
              : "Knowledge Check"
    );
    const currentQuestion = $derived(
        rounds[currentRound]?.question ??
            (Array.isArray(question)
                ? (question[currentRound] ?? question[question.length - 1] ?? "")
                : question)
    );
    // Prefix generation + currentRound so consecutive or regenerated rounds trigger state reset and reshuffle
    const roundKey = $derived(
        `${generation}:${currentRound}:${currentOptions.map((o) => o.id).join("\0")}`
    );

    $effect(() => {
        void roundKey;
        const ids = untrack(() => currentOptions.map((o) => o.id));
        orderedIds = shuffleAnswers ? shuffleItems(ids) : ids;
        selectedId = null;
        isSubmitted = false;
        isCorrectAnswer = false;
    });

    const displayOptions = $derived.by(() => {
        if (orderedIds.length === 0) return currentOptions;
        const byId = new Map(currentOptions.map((o) => [o.id, o]));
        return orderedIds
            .map((id) => byId.get(id))
            .filter((o): o is MultipleChoiceOption<T> => o !== undefined);
    });

    function selectOption(id: string | number) {
        if (isSubmitted) return;
        selectedId = id;
    }

    function submit() {
        if (selectedId === null || isSubmitted) return;
        isSubmitted = true;
        const selectedOption = currentOptions.find((o) => o.id === selectedId);
        if (selectedOption?.isCorrect) {
            isCorrectAnswer = true;
            if (isStreakMode) {
                streak += 1;
                if (streak >= targetCount && !allCompleted) {
                    allCompleted = true;
                    onCorrect?.();
                }
            } else if (!hasMoreRounds) {
                if (!allCompleted) {
                    allCompleted = true;
                    onCorrect?.();
                }
            }
        } else if (selectedOption) {
            isCorrectAnswer = false;
            if (isStreakMode) {
                streak = 0;
            }
            onIncorrect?.(selectedOption);
        }
    }

    function reset() {
        selectedId = null;
        isSubmitted = false;
        isCorrectAnswer = false;
    }

    function appendGeneratedRound() {
        if (!generateRound) return;
        const nextRoundData = normalizeGeneratedRound(generateRound(generatedRounds.length));
        generatedRounds = [...generatedRounds, nextRoundData];
        currentRound = generatedRounds.length - 1;
    }

    function nextRound() {
        if (isStreakMode) {
            appendGeneratedRound();
            return;
        }
        if (!hasMoreRounds) return;
        currentRound += 1;
    }

    function addMoreQuestion() {
        appendGeneratedRound();
    }
</script>

{#snippet statusIndicator(isSelected: boolean, isCorrect: boolean, isWrong: boolean)}
    <div
        class="w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors flex-shrink-0
            {isSelected || isCorrect || isWrong ? 'border-transparent' : 'border-border'}
            {isSelected && !isSubmitted ? 'bg-primary' : ''}
            {isCorrect ? 'bg-green-500' : ''}
            {isWrong ? 'bg-red-500' : ''}"
    >
        {#if isCorrect}
            <svg class="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="4" d="M5 13l4 4L19 7" />
            </svg>
        {:else}
            <div class="w-2 h-2 rounded-full bg-white {isSelected ? 'opacity-100' : 'opacity-0'}"></div>
        {/if}
    </div>
{/snippet}

{#snippet renderBody(ctx: QuizAudioContext)}
    {@const cardOutputNode = audioMode === "silent" ? ctx.silentOutputNode : ctx.outputNode}
    {@const isCompact = compactOptions && Boolean(optionView) && interactiveOptions}
    <div class="flex-1 min-h-0 overflow-y-auto flex flex-col pr-2">
        <div class="w-full my-auto flex flex-col gap-4">
            {#if children}
                {@render children({
                    outputNode: cardOutputNode,
                    silentOutputNode: ctx.silentOutputNode,
                    roundIndex: currentRound
                })}
            {/if}

            <div
                class="grid w-full mx-auto {isCompact
                    ? `gap-3 ${
                          displayOptions.length <= 2
                              ? 'grid-cols-2 max-w-lg'
                              : displayOptions.length === 3
                                ? 'grid-cols-1 sm:grid-cols-3 max-w-2xl'
                                : 'grid-cols-2 max-w-xl'
                      }`
                    : `grid-cols-1 md:grid-cols-2 gap-4 2xl:gap-6 ${
                          displayOptions.length <= 2 ? 'max-w-xl' : ''
                      }`}"
            >
                <!-- Key by generation + currentRound so child audio components inside optionView unmount cleanly between rounds -->
                {#each displayOptions as option, index (`${generation}:${currentRound}:${option.id}`)}
                    {@const label = option.label ?? optionLabel(index)}
                    {@const isSelected = selectedId === option.id}
                    {@const isCorrect = isSubmitted && Boolean(option.isCorrect)}
                    {@const isWrong = isSubmitted && isSelected && !option.isCorrect}

                    {#if optionView && interactiveOptions}
                        {#if compactOptions}
                            <div
                                class="relative flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border-2 transition-all w-full
                                    {isSelected && !isSubmitted ? 'border-primary bg-primary/5 shadow-inner' : 'bg-surface border-border'}
                                    {isCorrect ? 'border-green-500 bg-green-500/10' : ''}
                                    {isWrong ? 'border-red-500 bg-red-500/10' : ''}"
                            >
                                <div class="flex items-center flex-shrink-0">
                                    {@render optionView({
                                        option,
                                        label,
                                        index,
                                        roundIndex: currentRound,
                                        outputNode: cardOutputNode,
                                        isSelected,
                                        isSubmitted,
                                        isCorrect
                                    })}
                                </div>

                                <button
                                    type="button"
                                    onclick={() => selectOption(option.id)}
                                    disabled={isSubmitted}
                                    aria-pressed={isSelected}
                                    aria-label="Select {label}"
                                    class="flex items-center justify-end gap-2.5 flex-1 self-stretch py-1 pl-2 text-right
                                        {isSubmitted ? 'cursor-default' : 'cursor-pointer hover:opacity-90'}"
                                >
                                    <span class="text-xs font-bold uppercase tracking-widest text-text-secondary">
                                        {label}
                                    </span>
                                    {@render statusIndicator(isSelected, isCorrect, isWrong)}
                                </button>
                            </div>
                        {:else}
                            <div
                                class="relative flex flex-col p-5 rounded-2xl border-2 transition-all min-h-[160px] w-full
                                    {isSelected && !isSubmitted ? 'border-primary bg-primary/5 shadow-inner' : 'bg-surface border-border'}
                                    {isCorrect ? 'border-green-500 bg-green-500/10' : ''}
                                    {isWrong ? 'border-red-500 bg-red-500/10' : ''}"
                            >
                                <button
                                    type="button"
                                    onclick={() => selectOption(option.id)}
                                    disabled={isSubmitted}
                                    aria-pressed={isSelected}
                                    aria-label="Select {label}"
                                    class="flex items-center justify-between gap-3 w-full pb-3 mb-4 border-b border-border/30 text-left
                                        {isSubmitted ? 'cursor-default' : 'cursor-pointer hover:opacity-90'}"
                                >
                                    <span class="text-xs font-bold uppercase tracking-widest text-text-secondary">
                                        {label}
                                    </span>
                                    {@render statusIndicator(isSelected, isCorrect, isWrong)}
                                </button>

                                <div class="flex-1 flex flex-col items-center justify-center w-full">
                                    {@render optionView({
                                        option,
                                        label,
                                        index,
                                        roundIndex: currentRound,
                                        outputNode: cardOutputNode,
                                        isSelected,
                                        isSubmitted,
                                        isCorrect
                                    })}
                                </div>
                            </div>
                        {/if}
                    {:else}
                        <button
                            type="button"
                            onclick={() => selectOption(option.id)}
                            disabled={isSubmitted}
                            class="relative flex flex-col items-center justify-center p-6 rounded-2xl border-2 transition-all text-center group min-h-[160px] w-full
                                {isSubmitted ? 'cursor-default' : 'hover:border-primary/50 hover:bg-primary/5 hover:shadow-lg active:scale-[0.99]'}
                                {isSelected && !isSubmitted ? 'border-primary bg-primary/5 shadow-inner' : 'bg-surface border-border'}
                                {isCorrect ? 'border-green-500 bg-green-500/10 text-green-700 dark:text-green-400' : ''}
                                {isWrong ? 'border-red-500 bg-red-500/10 text-red-700 dark:text-red-400' : ''}"
                        >
                            <div class="absolute top-4 right-4">
                                {@render statusIndicator(isSelected, isCorrect, isWrong)}
                            </div>

                            <div class="text-lg font-medium leading-relaxed w-full">
                                {#if optionView}
                                    {@render optionView({
                                        option,
                                        label,
                                        index,
                                        roundIndex: currentRound,
                                        outputNode: cardOutputNode,
                                        isSelected,
                                        isSubmitted,
                                        isCorrect
                                    })}
                                {:else if typeof option.content === "string"}
                                    <span>{option.content}</span>
                                {:else if option.content}
                                    {@render option.content()}
                                {:else}
                                    <span>{label}</span>
                                {/if}
                            </div>
                        </button>
                    {/if}
                {/each}
            </div>

            {#if extra}
                <div class="w-full">
                    {@render extra({
                        outputNode: cardOutputNode,
                        silentOutputNode: ctx.silentOutputNode,
                        roundIndex: currentRound
                    })}
                </div>
            {/if}
        </div>
    </div>
{/snippet}

{#snippet renderActions({ nextHref }: { nextHref: string | null })}
    <div class="flex items-center gap-4">
        {#if isSubmitted && hasMoreRounds && (isCorrectAnswer || isStreakMode)}
            <button
                type="button"
                onclick={nextRound}
                class="px-8 md:px-12 py-3 bg-primary text-white rounded-xl font-bold shadow-lg hover:bg-primary-variant hover:shadow-xl transition-all active:scale-95 text-base md:text-lg whitespace-nowrap"
            >
                Next Question
            </button>
        {:else}
            {#if isSubmitted && !isCorrectAnswer && !isStreakMode}
                <button
                    type="button"
                    onclick={reset}
                    class="btn border-2 border-border px-6 md:px-8 py-3 rounded-xl font-bold hover:bg-base-200 transition-all hover:shadow-md active:scale-95 text-sm md:text-base whitespace-nowrap"
                >
                    Try Again
                </button>
            {:else if isSubmitted && (isCorrectAnswer || isStreakMode) && allowMoreQuestions && generateRound}
                <button
                    type="button"
                    onclick={addMoreQuestion}
                    class="btn border-2 border-border px-6 md:px-8 py-3 rounded-xl font-bold hover:bg-base-200 transition-all hover:shadow-md active:scale-95 text-sm md:text-base whitespace-nowrap"
                >
                    More Questions
                </button>
            {/if}

            {#if isSubmitted && (isCorrectAnswer || isStreakMode) && !hasMoreRounds && nextHref}
                <a
                    href={nextHref}
                    class="inline-flex items-center justify-center px-8 md:px-12 py-3 bg-primary text-white rounded-xl font-bold shadow-lg hover:bg-primary-variant hover:shadow-xl hover:no-underline transition-all active:scale-95 text-base md:text-lg whitespace-nowrap"
                >
                    Continue Lesson
                </a>
            {:else}
                <button
                    type="button"
                    onclick={submit}
                    disabled={selectedId === null || isSubmitted}
                    class="px-8 md:px-12 py-3 bg-primary text-white rounded-xl font-bold shadow-lg hover:bg-primary-variant hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-95 text-base md:text-lg whitespace-nowrap"
                >
                    Check Answer
                </button>
            {/if}
        {/if}
    </div>
{/snippet}

<Quiz
    question={currentQuestion}
    {leftHeading}
    {layout}
    {audioMode}
    {audioOverlay}
    passed={allCompleted}
    {prev}
    {next}
    body={renderBody}
    actions={renderActions}
/>
