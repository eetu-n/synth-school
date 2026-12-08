<script lang="ts" generics="T = unknown">
    import MultipleChoice from "$lib/components/quiz/MultipleChoice.svelte";
    import GateButton from "$lib/components/ui/inputs/GateButton.svelte";
    import Toggle from "$lib/components/ui/inputs/Toggle.svelte";
    import type {
        AudioCompareQuizProps,
        MultipleChoiceBodyContext,
        MultipleChoiceOption,
        OptionViewContext
    } from "$lib/quiz/types";

    let {
        audio,
        extra,
        control = "button",
        playLabel,
        audioMode = "audible",
        currentRound = $bindable(0),
        ...mcProps
    }: AudioCompareQuizProps<T> = $props();

    let activeOption = $state<MultipleChoiceOption<T> | null>(null);
    let lastActiveOption = $state<MultipleChoiceOption<T> | null>(null);

    $effect(() => {
        void currentRound;
        void mcProps.options;
        void mcProps.generateRound;
        void mcProps.questionCount;
        activeOption = null;
        lastActiveOption = null;
    });

    function setOptionActive(option: MultipleChoiceOption<T>, active: boolean) {
        if (active) {
            activeOption = option;
            lastActiveOption = option;
        } else if (activeOption?.id === option.id) {
            activeOption = null;
        }
    }
</script>

{#snippet renderOption({ option }: OptionViewContext<T>)}
    <div class="flex items-center justify-center p-2">
        {#if control === "button"}
            <GateButton
                bind:gate={() => activeOption?.id === option.id, (v) => setOptionActive(option, v)}
                label={playLabel ?? "Play"}
            />
        {:else}
            <Toggle
                colored={true}
                bind:checked={() => activeOption?.id === option.id, (v) => setOptionActive(option, v)}
            >
                {playLabel ?? "Play"}
            </Toggle>
        {/if}
    </div>
{/snippet}

{#snippet renderAudio(ctx: MultipleChoiceBodyContext)}
    {@render audio({
        ...ctx,
        activeOption,
        lastActiveOption,
        isPlaying: activeOption !== null
    })}
{/snippet}

{#snippet renderExtra(ctx: MultipleChoiceBodyContext)}
    {#if extra}
        {@render extra({
            ...ctx,
            activeOption,
            lastActiveOption,
            isPlaying: activeOption !== null
        })}
    {/if}
{/snippet}

<MultipleChoice
    {...mcProps}
    {audioMode}
    bind:currentRound
    optionView={renderOption}
    extra={extra ? renderExtra : undefined}
    children={renderAudio}
/>
