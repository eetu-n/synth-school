<script module lang="ts">
    import type { FilterType } from "$lib/audio/nodes/FilterResponseAnalyzer";

    export interface FilterOption {
        cutoff?: number;
        q?: number;
        type?: FilterType;
        slope?: number;
    }
</script>

<script lang="ts">
    import type { Snippet } from "svelte";
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import type CascadingFilterNode from "$lib/audio/nodes/CascadingFilterNode";
    import Noise from "$lib/components/audio/Noise.svelte";
    import Filter from "$lib/components/audio/nodes/Filter.svelte";
    import MultipleChoice from "$lib/components/quiz/MultipleChoice.svelte";
    import Frequency from "$lib/components/ui/viz/Frequency.svelte";
    import type { QuizOption } from "$lib/quiz/types";

    type QuestionContent = string | Snippet;

    interface Props {
        question: QuestionContent | QuestionContent[];
        options: QuizOption<FilterOption>[] | QuizOption<FilterOption>[][];
        showFrequency?: boolean;
        showFilterCurve?: boolean;
        control?: "button" | "toggle";
        shuffleAnswers?: boolean;
        prev?: string | null;
        next?: string | null;
        onCorrect?: () => void;
        onIncorrect?: (selected: QuizOption<FilterOption>) => void;
    }

    const EMPTY_LINE_DATA: { f: number; value: number }[] = [];

    let {
        question,
        options,
        showFrequency = false,
        showFilterCurve = true,
        control = "button",
        shuffleAnswers = true,
        prev,
        next,
        onCorrect,
        onIncorrect
    }: Props = $props();

    let filterNodes = $state<Record<string, CascadingFilterNode | null>>({});
    let filterLineData = $state<Record<string, { f: number; value: number }[]>>({});
    let playing = $state<Record<string, boolean>>({});

    function getActiveLineData(roundIndex: number): { f: number; value: number }[] {
        if (!showFilterCurve) return EMPTY_LINE_DATA;
        const prefix = `${roundIndex}:`;
        for (const [key, isPlaying] of Object.entries(playing)) {
            if (isPlaying && key.startsWith(prefix)) {
                return filterLineData[key] ?? EMPTY_LINE_DATA;
            }
        }
        return EMPTY_LINE_DATA;
    }
</script>

{#snippet frequencyExtra({ outputNode, roundIndex }: { outputNode: RoutedAudioNode | null; roundIndex: number })}
    <Frequency
        inputNode={outputNode}
        lineData={getActiveLineData(roundIndex)}
    />
{/snippet}

<MultipleChoice
    audioMode="audible"
    {question}
    {options}
    {shuffleAnswers}
    {prev}
    {next}
    {onCorrect}
    {onIncorrect}
    extra={showFrequency ? frequencyExtra : undefined}
>
    {#snippet optionView({ option, roundIndex, outputNode })}
        {@const nodeKey = `${roundIndex}:${option.id}`}
        <div class="flex flex-col items-center gap-2">
            <Noise
                {control}
                bind:isPlaying={() => playing[nodeKey] ?? false, (v) => (playing[nodeKey] = v)}
                outputNode={filterNodes[nodeKey] ?? null}
            />
            <Filter
                type={option.value?.type ?? "lowpass"}
                cutoff={option.value?.cutoff ?? 1000}
                q={option.value?.q ?? 1}
                slope={option.value?.slope ?? 1}
                bind:node={() => filterNodes[nodeKey] ?? null, (v) => (filterNodes[nodeKey] = v)}
                bind:lineData={() => filterLineData[nodeKey] ?? EMPTY_LINE_DATA, (v) => (filterLineData[nodeKey] = v)}
                {outputNode}
            />
        </div>
    {/snippet}
</MultipleChoice>
