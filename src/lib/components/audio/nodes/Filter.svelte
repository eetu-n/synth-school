<script lang="ts">
    import type { Snippet } from "svelte";
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import { setAudioOutput } from "$lib/audio/framework/audioOutputContext";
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
        outputNode,
        node = $bindable<CascadingFilterNode | null>(null),
        lineData = $bindable<{ f: number; value: number }[]>([]),
        children
    }: {
        name?: string;
        cutoff?: number;
        q?: number;
        type?: FilterType;
        slope?: number;
        smooth?: boolean;
        inputNode?: RoutedAudioNode | null;
        outputNode?: RoutedAudioNode | null;
        node?: CascadingFilterNode | null;
        lineData?: { f: number; value: number }[];
        children?: Snippet;
    } = $props();

    const audio = useAudioNode((ctx) => new CascadingFilterNode(name, ctx, slope), {
        inputNode: () => inputNode,
        outputNode: () => outputNode
    });

    setAudioOutput(() => audio.current);

    $effect(() => {
        node = audio.current;
    });

    $effect(() => {
        const filter = audio.current;
        if (!filter) {
            lineData = [];
            return;
        }
        filter.setParams({ cutoff, q, type, slope, smooth });
        lineData = filter.getLineData();
    });
</script>

{#if children}
    {@render children()}
{/if}
