<script lang="ts">
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import { DEFAULT_SYNTH_PARAMS, type SynthParams } from "$lib/audio/synthParams";
    import SubtractiveVoice from "$lib/components/audio/SubtractiveVoice.svelte";
    import GateButton from "$lib/components/ui/inputs/GateButton.svelte";

    let {
        outputNode,
        buttonLabel = "TRIGGER",
        params = DEFAULT_SYNTH_PARAMS
    }: {
        outputNode?: RoutedAudioNode | null;
        buttonLabel?: string;
        params?: Partial<SynthParams>;
    } = $props();

    let gate = $state(false);
</script>

<SubtractiveVoice
    {outputNode}
    {params}
    {gate}
/>

<GateButton
    bind:gate
    pad
    class="h-32 shadow-xl group relative overflow-hidden"
>
    <!-- Simple visual feedback glow -->
    {#if gate}
        <div class="absolute inset-0 bg-white/20 animate-pulse"></div>
    {/if}

    <div class="flex flex-col items-center gap-1">
        <span class="relative z-10">{gate ? "HOLDING" : buttonLabel}</span>
    </div>
</GateButton>
