<script lang="ts">
    import MultipleChoice from "$lib/components/quiz/MultipleChoice.svelte";
    import Chart from "$lib/components/ui/viz/Chart.svelte";
    import type { MultipleChoiceOption } from "$lib/quiz/types";

    interface Props {
        fa: (t: number) => number;
        fb: (t: number) => number;
        f0: (t: number) => number;
        f1: (t: number) => number;
        f2: (t: number) => number;
        f3: (t: number) => number;
        prev?: string | null;
        next?: string | null;
    }

    type SignalFn = (t: number) => number;

    let { fa, fb, f0, f1, f2, f3, prev, next }: Props = $props();

    const mcOptions = $derived<MultipleChoiceOption<SignalFn>[]>(
        [f0, f1, f2, f3].map((f, i) => ({
            id: i,
            value: f,
            isCorrect: i === 0
        }))
    );
</script>

<MultipleChoice
    {question}
    options={mcOptions}
    layout="split"
    interactiveOptions={false}
    {prev}
    {next}
>
    {#snippet optionView({ option })}
        {#if option.value}
            <div class="w-full scale-75 -my-8">
                <Chart signal={option.value} showAxisLabels={true} showLabels={false} duration={1} />
            </div>
        {/if}
    {/snippet}
</MultipleChoice>

{#snippet question()}
    <p>Which one of these signals is created by summing signals A and B?</p>

    <div class="grid grid-cols-1 gap-2">
        <div class="scale-75 -my-12">
            <Chart
                signal={fa}
                label="Signal A"
                showAxisLabels={true}
                showLabels={true}
                duration={1}
            />
        </div>
        <div class="scale-75 -my-12">
            <Chart
                signal={fb}
                label="Signal B"
                showAxisLabels={true}
                showLabels={true}
                duration={1}
                color="#3b82f6"
            />
        </div>
    </div>
{/snippet}
