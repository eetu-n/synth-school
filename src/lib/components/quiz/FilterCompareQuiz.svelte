<script module lang="ts">
    import type { FilterType } from "$lib/audio/nodes/FilterResponseAnalyzer";
    import type { ComparisonSpec } from "$lib/quiz/types";

    export interface FilterOption {
        cutoff?: number;
        q?: number;
        type?: FilterType;
        slope?: number;
    }

    export type FilterRandomConfig = ComparisonSpec<Required<FilterOption>>;
</script>

<script lang="ts">
    import Filter from "$lib/components/audio/nodes/Filter.svelte";
    import NoiseNode from "$lib/components/audio/nodes/Noise.svelte";
    import AudioCompareQuiz from "$lib/components/quiz/AudioCompareQuiz.svelte";
    import Frequency from "$lib/components/ui/viz/Frequency.svelte";
    import { createComparisonRoundGenerator } from "$lib/quiz/roundGenerator";
    import type { AudioCompareContext, AudioCompareQuizProps, ParamSpecMap } from "$lib/quiz/types";

    interface Props extends Omit<AudioCompareQuizProps<FilterOption>, "audio" | "extra"> {
        showFrequency?: boolean;
        showFilterCurve?: boolean;
        random?: FilterRandomConfig;
    }

    const EMPTY_LINE_DATA: { f: number; value: number }[] = [];

    const DEFAULT_FILTER_OPTION: Required<FilterOption> = {
        type: "lowpass",
        cutoff: 1000,
        q: 1,
        slope: 1
    };

    const DEFAULT_FILTER_RANGES: ParamSpecMap<Required<FilterOption>> = {
        type: { values: ["lowpass", "highpass", "bandpass"] },
        cutoff: { min: 200, max: 6000, scale: "log", step: 10, minSeparation: 1.6 },
        q: { min: 0.5, max: 12, scale: "linear", step: 0.5, minSeparation: 2.5 },
        slope: { values: [1, 2, 4] }
    };

    let {
        showFrequency = false,
        showFilterCurve = true,
        random,
        generateRound,
        ...quizProps
    }: Props = $props();

    const resolvedGenerateRound = $derived(
        generateRound ??
            (random
                ? createComparisonRoundGenerator<Required<FilterOption>>(random, {
                      defaults: DEFAULT_FILTER_OPTION,
                      ranges: DEFAULT_FILTER_RANGES
                  })
                : undefined)
    );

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
    generateRound={resolvedGenerateRound}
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
