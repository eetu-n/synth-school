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
    import Filter from "$lib/components/audio/nodes/Filter.svelte";
    import NoiseNode from "$lib/components/audio/nodes/Noise.svelte";
    import AudioCompareQuiz from "$lib/components/quiz/AudioCompareQuiz.svelte";
    import Frequency from "$lib/components/ui/viz/Frequency.svelte";
    import type { AudioCompareContext, AudioCompareQuizProps } from "$lib/quiz/types";

    interface Props extends Omit<AudioCompareQuizProps<FilterOption>, "audio" | "extra"> {
        showFrequency?: boolean;
        showFilterCurve?: boolean;
    }

    const EMPTY_LINE_DATA: { f: number; value: number }[] = [];

    let {
        showFrequency = false,
        showFilterCurve = true,
        ...quizProps
    }: Props = $props();

    let lineData = $state<{ f: number; value: number }[]>(EMPTY_LINE_DATA);
</script>

{#snippet frequencyExtra({ isPlaying, outputNode }: AudioCompareContext<FilterOption>)}
    <Frequency
        inputNode={outputNode}
        lineData={isPlaying && showFilterCurve ? lineData : EMPTY_LINE_DATA}
    />
{/snippet}

<AudioCompareQuiz
    {...quizProps}
    extra={showFrequency ? frequencyExtra : undefined}
>
    {#snippet audio({ isPlaying, lastActiveOption })}
        <Filter
            type={lastActiveOption?.value?.type ?? "lowpass"}
            cutoff={lastActiveOption?.value?.cutoff ?? 1000}
            q={lastActiveOption?.value?.q ?? 1}
            slope={lastActiveOption?.value?.slope ?? 1}
            bind:lineData
        >
            <NoiseNode playing={isPlaying} />
        </Filter>
    {/snippet}
</AudioCompareQuiz>
