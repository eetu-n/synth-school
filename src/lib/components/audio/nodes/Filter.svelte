<script lang="ts">
    import type { Snippet } from "svelte";
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import { setAudioOutput } from "$lib/audio/framework/audioOutputContext";
    import { useAudioNode, type AudioNodeTargets } from "$lib/audio/framework/useAudioNode.svelte";
    import CascadingFilterNode from "$lib/audio/nodes/CascadingFilterNode";
    import type { FilterType } from "$lib/audio/nodes/FilterResponseAnalyzer";
    import type Sequencer from "$lib/audio/sequencer";

    let {
        name = "filter",
        cutoff = 2000,
        q = 0,
        type = "lowpass",
        slope = 1,
        smooth = false,
        sequencer = null,
        midiFollow = false,
        midiFollowRef = 60,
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
        sequencer?: Sequencer | null;
        midiFollow?: boolean | number;
        midiFollowRef?: number;
        inputNode?: RoutedAudioNode | null;
        outputNode?: AudioNodeTargets;
        node?: CascadingFilterNode | null;
        lineData?: { f: number; value: number }[];
        children?: Snippet;
    } = $props();

    const audio = useAudioNode((ctx) => new CascadingFilterNode(name, ctx, slope), {
        inputNode: () => inputNode,
        outputNode: () => outputNode
    });

    setAudioOutput(() => audio.current);

    let scheduleVersion = $state(0);

    $effect(() => {
        node = audio.current;
    });

    $effect(() => {
        const filter = audio.current;
        const seq = sequencer;
        if (!filter) return;
        filter.setSequencer(seq);
        const unsubscribe = seq?.subscribe(() => {
            scheduleVersion += 1;
        });
        return () => {
            unsubscribe?.();
            filter.setSequencer(null);
        };
    });

    $effect(() => {
        const filter = audio.current;
        if (!filter) {
            lineData = [];
            return;
        }
        filter.setParams({ cutoff, q, type, slope, smooth, midiFollow, midiFollowRef });
        lineData = filter.getLineData();
    });

    $effect(() => {
        void scheduleVersion;
        void sequencer;
        void midiFollow;
        const filter = audio.current;
        if (!filter || !filter.isFollowingSequence()) return;

        let rafId = 0;
        let lastCutoff = -1;
        const tick = () => {
            const following = filter.isFollowingSequence();
            const currentCutoff = filter.getEffectiveCutoff();
            if (Math.abs(currentCutoff - lastCutoff) > 0.25) {
                lastCutoff = currentCutoff;
                lineData = filter.getLineData();
            }
            if (following) {
                rafId = requestAnimationFrame(tick);
            }
        };
        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    });
</script>

{#if children}
    {@render children()}
{/if}
