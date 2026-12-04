<script lang="ts">
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import { useAudioNode } from "$lib/audio/framework/useAudioNode.svelte";
    import NoiseNode from "$lib/audio/nodes/NoiseNode";
    import GateButton from "$lib/components/ui/inputs/GateButton.svelte";
    import Toggle from "$lib/components/ui/inputs/Toggle.svelte";

    let {
        outputNode = null,
        node = $bindable<RoutedAudioNode<any> | null>(null),
        isPlaying = $bindable(false),
        control = "toggle",
        label
    }: {
        outputNode?: RoutedAudioNode<any> | null;
        node?: RoutedAudioNode<any> | null;
        isPlaying?: boolean;
        control?: "toggle" | "button";
        label?: string;
    } = $props();

    const audio = useAudioNode((ctx) => new NoiseNode("noise", ctx), () => outputNode);

    $effect(() => {
        node = audio.current;
    });

    $effect(() => {
        audio.current?.setPlaying(isPlaying);
    });
</script>

<div class="flex items-center justify-center p-2">
    {#if control === "button"}
        <GateButton bind:gate={isPlaying} label={label ?? "Play"} />
    {:else}
        <Toggle colored={true} bind:checked={isPlaying}>{label ?? "Play Noise"}</Toggle>
    {/if}
</div>
