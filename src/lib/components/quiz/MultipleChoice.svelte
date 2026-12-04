<script lang="ts" generics="T = unknown">
    import { untrack, type Snippet } from "svelte";
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import Quiz from "$lib/components/quiz/Quiz.svelte";
    import { optionLabel, shuffleItems } from "$lib/quiz/matching";
    import type { QuizOption } from "$lib/quiz/types";

    type AudioOverlayMode = "neither" | "left" | "right" | "both" | "none" | boolean;

    interface MultipleChoiceOption<TValue> extends QuizOption<TValue> {
        content?: string | Snippet;
    }

    interface OptionViewContext<TValue> {
        option: MultipleChoiceOption<TValue>;
        label: string;
        index: number;
        outputNode: RoutedAudioNode<any> | null;
        isSelected: boolean;
        isSubmitted: boolean;
        isCorrect: boolean;
    }

    interface Props {
        question: string | Snippet;
        options: MultipleChoiceOption<T>[];
        optionView?: Snippet<[OptionViewContext<T>]>;
        audioMode?: "none" | "audible" | "silent";
        audioOverlay?: AudioOverlayMode;
        shuffleAnswers?: boolean;
        prev?: string | null;
        next?: string | null;
        onCorrect?: () => void;
        onIncorrect?: (selected: MultipleChoiceOption<T>) => void;
    }

    let {
        question,
        options,
        optionView,
        audioMode = "none",
        audioOverlay,
        shuffleAnswers = true,
        prev,
        next,
        onCorrect,
        onIncorrect
    }: Props = $props();

    let orderedIds = $state<Array<string | number>>([]);
    let selectedId = $state<string | number | null>(null);
    let isSubmitted = $state(false);
    let isCorrectAnswer = $state(false);

    const optionKey = $derived(options.map((o) => o.id).join("\0"));

    $effect(() => {
        void optionKey;
        const ids = untrack(() => options.map((o) => o.id));
        orderedIds = shuffleAnswers ? shuffleItems(ids) : ids;
        selectedId = null;
        isSubmitted = false;
        isCorrectAnswer = false;
    });

    const displayOptions = $derived.by(() => {
        if (orderedIds.length === 0) return options;
        const byId = new Map(options.map((o) => [o.id, o]));
        return orderedIds
            .map((id) => byId.get(id))
            .filter((o): o is MultipleChoiceOption<T> => o !== undefined);
    });

    function selectOption(id: string | number) {
        if (isSubmitted) return;
        selectedId = id;
    }

    function submit() {
        if (selectedId === null) return;
        isSubmitted = true;
        const selectedOption = options.find((o) => o.id === selectedId);
        if (selectedOption?.isCorrect) {
            isCorrectAnswer = true;
            onCorrect?.();
        } else if (selectedOption) {
            isCorrectAnswer = false;
            onIncorrect?.(selectedOption);
        }
    }

    function reset() {
        selectedId = null;
        isSubmitted = false;
        isCorrectAnswer = false;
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

{#snippet renderBody(ctx: { outputNode: RoutedAudioNode<any> | null; silentOutputNode: RoutedAudioNode<any> | null })}
    {@const cardOutputNode = audioMode === "silent" ? ctx.silentOutputNode : ctx.outputNode}
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 2xl:gap-6 flex-grow overflow-y-auto pr-2">
        {#each displayOptions as option, index (option.id)}
            {@const label = option.label ?? optionLabel(index)}
            {@const isSelected = selectedId === option.id}
            {@const isCorrect = isSubmitted && Boolean(option.isCorrect)}
            {@const isWrong = isSubmitted && isSelected && !option.isCorrect}

            {#if optionView}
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

                    <div class="flex-1 flex flex-col justify-center w-full">
                        {@render optionView({
                            option,
                            label,
                            index,
                            outputNode: cardOutputNode,
                            isSelected,
                            isSubmitted,
                            isCorrect
                        })}
                    </div>
                </div>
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
                        {#if typeof option.content === "string"}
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
{/snippet}

{#snippet renderActions()}
    <div class="flex items-center gap-4">
        {#if isSubmitted && !isCorrectAnswer}
            <button
                type="button"
                onclick={reset}
                class="btn border-2 border-border px-6 md:px-8 py-3 rounded-xl font-bold hover:bg-base-200 transition-all hover:shadow-md active:scale-95 text-sm md:text-base whitespace-nowrap"
            >
                Try Again
            </button>
        {/if}

        <button
            type="button"
            onclick={submit}
            disabled={selectedId === null || isSubmitted}
            class="px-8 md:px-12 py-3 bg-primary text-white rounded-xl font-bold shadow-lg hover:bg-primary-variant hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-95 text-base md:text-lg whitespace-nowrap"
        >
            Check Answer
        </button>
    </div>
{/snippet}

<Quiz
    {question}
    {audioMode}
    {audioOverlay}
    passed={isCorrectAnswer}
    {prev}
    {next}
    body={renderBody}
    actions={renderActions}
/>
