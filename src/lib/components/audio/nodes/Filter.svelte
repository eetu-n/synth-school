<script lang="ts">
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import { useAudioNode } from "$lib/audio/framework/useAudioNode.svelte";
    import CascadingFilterNode from "$lib/audio/nodes/CascadingFilterNode";
    import type { FilterType } from "$lib/audio/nodes/FilterResponseAnalyzer";

    let {
        name = "filter",
        cutoff = 2000,
        q = 0,
        type = "lowpass",
        slope = 1,
        smooth = false,
        inputNode = null,
        outputNode = null,
        node = $bindable<CascadingFilterNode | null>(null)
    }: {
        name?: string;
        cutoff?: number;
        q?: number;
        type?: FilterType;
        slope?: number;
        smooth?: boolean;
        inputNode?: RoutedAudioNode<any> | null;
        outputNode?: RoutedAudioNode<any> | null;
        node?: CascadingFilterNode | null;
    } = $props();

    const audio = useAudioNode((ctx) => new CascadingFilterNode(name, ctx, slope), {
        inputNode: () => inputNode,
        outputNode: () => outputNode
    });

    $effect(() => {
        node = audio.current;
    });

    $effect(() => {
        audio.current?.setParams({ cutoff, q, type, slope, smooth });
    });
</script>
