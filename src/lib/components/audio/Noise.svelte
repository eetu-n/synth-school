<script lang="ts">
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import type NoiseNode from "$lib/audio/nodes/NoiseNode";
    import NoiseAudioNode from "$lib/components/audio/nodes/Noise.svelte";
    import GateButton from "$lib/components/ui/inputs/GateButton.svelte";
    import Toggle from "$lib/components/ui/inputs/Toggle.svelte";

    let {
        outputNode,
        node = $bindable<RoutedAudioNode | null>(null),
        isPlaying = $bindable(false),
        control = "toggle",
        label
    }: {
        outputNode?: RoutedAudioNode | null;
        node?: RoutedAudioNode | null;
        isPlaying?: boolean;
        control?: "toggle" | "button";
        label?: string;
    } = $props();

    let audioNode = $state<NoiseNode | null>(null);

    $effect(() => {
        node = audioNode;
    });
</script>

<NoiseAudioNode playing={isPlaying} {outputNode} bind:node={audioNode} />

<div class="flex items-center justify-center p-2">
    {#if control === "button"}
        <GateButton bind:gate={isPlaying} label={label ?? "Play"} />
    {:else}
        <Toggle colored={true} bind:checked={isPlaying}>{label ?? "Play Noise"}</Toggle>
    {/if}
</div>
