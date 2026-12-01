<script lang="ts">
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import { useAudioNode } from "$lib/audio/framework/useAudioNode.svelte";
    import VcaNode from "$lib/audio/nodes/VcaNode";

    let {
        name = "vca",
        gain = 0,
        inputNode = null,
        outputNode = null,
        node = $bindable<VcaNode | null>(null)
    }: {
        name?: string;
        gain?: number;
        inputNode?: RoutedAudioNode<any> | null;
        outputNode?: RoutedAudioNode<any> | null;
        node?: VcaNode | null;
    } = $props();

    const audio = useAudioNode((ctx) => new VcaNode(name, ctx, gain), {
        inputNode: () => inputNode,
        outputNode: () => outputNode
    });

    $effect(() => {
        node = audio.current;
    });

    $effect(() => {
        audio.current?.setGain(gain);
    });
</script>
