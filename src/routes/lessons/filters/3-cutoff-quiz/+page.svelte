<script lang="ts">
    import type CascadingFilterNode from "$lib/audio/nodes/CascadingFilterNode";
    import Noise from "$lib/components/audio/Noise.svelte";
    import Filter from "$lib/components/audio/nodes/Filter.svelte";
    import MultipleChoice from "$lib/components/quiz/MultipleChoice.svelte";
    import type { QuizOption } from "$lib/quiz/types";

    interface CutoffOption {
        cutoff: number;
    }

    const options: QuizOption<CutoffOption>[] = [
        { id: "low", value: { cutoff: 400 }, isCorrect: true },
        { id: "high", value: { cutoff: 2000 }, isCorrect: false }
    ];

    let filterNodes = $state<Record<string | number, CascadingFilterNode | null>>({
        low: null,
        high: null
    });
</script>

<MultipleChoice
    audioMode="audible"
    question="Which filter cutoff is lower?"
    {options}
>
    {#snippet optionView({ option, outputNode })}
        <div class="flex flex-col items-center gap-2">
            <Noise
                control="button"
                outputNode={filterNodes[option.id]}
            />
            <Filter
                type="lowpass"
                cutoff={option.value?.cutoff ?? 1000}
                q={1}
                slope={1}
                bind:node={filterNodes[option.id]}
                {outputNode}
            />
        </div>
    {/snippet}
</MultipleChoice>
