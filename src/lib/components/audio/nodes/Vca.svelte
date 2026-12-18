<script lang="ts">
    import type { Snippet } from "svelte";
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import { setAudioOutput } from "$lib/audio/framework/audioOutputContext";
    import { useAudioNode, type AudioNodeTargets } from "$lib/audio/framework/useAudioNode.svelte";
    import VcaNode from "$lib/audio/nodes/VcaNode";

    let {
        name = "vca",
        gain = 0,
        inputNode = null,
        outputNode,
        node = $bindable<VcaNode | null>(null),
        children
    }: {
        name?: string;
        gain?: number;
        inputNode?: RoutedAudioNode | null;
        outputNode?: AudioNodeTargets;
        node?: VcaNode | null;
        children?: Snippet;
    } = $props();

    const audio = useAudioNode((ctx) => new VcaNode(name, ctx, gain), {
        inputNode: () => inputNode,
        outputNode: () => outputNode
    });

    setAudioOutput(() => audio.current);

    $effect(() => {
        node = audio.current;
    });

    $effect(() => {
        audio.current?.setGain(gain);
    });
</script>

{#if children}
    {@render children()}
{/if}
