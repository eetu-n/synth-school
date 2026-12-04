<script lang="ts">
    import type CascadingFilterNode from "$lib/audio/nodes/CascadingFilterNode";
    import Noise from "$lib/components/audio/Noise.svelte";
    import Filter from "$lib/components/audio/nodes/Filter.svelte";
    import MultipleChoice from "$lib/components/quiz/MultipleChoice.svelte";
    import type { QuizOption } from "$lib/quiz/types";

    interface CutoffOption {
        cutoff: number;
    }

    const options: QuizOption<CutoffOption>[][] = [
        [
            { id: "low", value: { cutoff: 400 }, isCorrect: true },
            { id: "high", value: { cutoff: 2000 }, isCorrect: false }
        ],
        [
            { id: "low", value: { cutoff: 600 }, isCorrect: true },
            { id: "high", value: { cutoff: 1500 }, isCorrect: false }
        ],
        [
            { id: "low", value: { cutoff: 800 }, isCorrect: true },
            { id: "high", value: { cutoff: 1300 }, isCorrect: false }
        ]
    ];

    let filterNodes = $state<Record<string, CascadingFilterNode | null>>(
        Object.fromEntries(
            options.flatMap((round, roundIndex) =>
                round.map((option) => [`${roundIndex}:${option.id}`, null])
            )
        )
    );
</script>

<MultipleChoice
    audioMode="audible"
    question="Which lowpass filter has a lower cutoff?"
    {options}
>
    {#snippet optionView({ option, roundIndex, outputNode })}
        {@const nodeKey = `${roundIndex}:${option.id}`}
        <div class="flex flex-col items-center gap-2">
            <Noise
                control="button"
                outputNode={filterNodes[nodeKey]}
            />
            <Filter
                type="lowpass"
                cutoff={option.value?.cutoff ?? 1000}
                q={1}
                slope={1}
                bind:node={filterNodes[nodeKey]}
                {outputNode}
            />
        </div>
    {/snippet}
</MultipleChoice>
