<script lang="ts">
    import type AutomationNode from "$lib/audio/framework/AutomationNode";
    import { useAutomationNode, type AudioParamTargets } from "$lib/audio/framework/useAutomationNode.svelte";
    import CvGainNode from "$lib/audio/nodes/CvGainNode";

    type AutomationSourceTargets =
        | AutomationNode
        | null
        | undefined
        | readonly (AutomationNode | null | undefined)[];

    let {
        name = "cv_gain",
        source = null,
        sources,
        gain = 1,
        targetParam = null,
        node = $bindable<CvGainNode | null>(null)
    }: {
        name?: string;
        source?: AutomationNode | null;
        sources?: AutomationSourceTargets;
        gain?: number;
        targetParam?: AudioParamTargets;
        node?: CvGainNode | null;
    } = $props();

    const audio = useAutomationNode((ctx) => new CvGainNode(name, ctx, gain), () => targetParam);

    const resolvedSources = $derived.by(() => {
        const raw = sources !== undefined ? sources : source;
        if (!raw) return [];
        const list = Array.isArray(raw) ? raw : [raw];
        return list.filter((s): s is AutomationNode => s != null);
    });

    let activeGain: CvGainNode | null = null;
    const connectedSources = new Set<AutomationNode>();

    $effect(() => {
        node = audio.current;
    });

    $effect(() => {
        audio.current?.setGain(gain);
    });

    $effect(() => {
        const currentGain = audio.current;
        const nextSources = new Set(resolvedSources);

        if (activeGain !== currentGain) {
            if (activeGain) {
                for (const src of connectedSources) {
                    activeGain.disconnectFrom(src);
                }
            }
            connectedSources.clear();
            activeGain = currentGain;
        }

        if (!currentGain) return;

        for (const src of connectedSources) {
            if (!nextSources.has(src)) {
                currentGain.disconnectFrom(src);
                connectedSources.delete(src);
            }
        }
        for (const src of nextSources) {
            if (!connectedSources.has(src)) {
                currentGain.connectFrom(src);
                connectedSources.add(src);
            }
        }
    });

    $effect(() => {
        return () => {
            if (activeGain) {
                for (const src of connectedSources) {
                    activeGain.disconnectFrom(src);
                }
            }
            connectedSources.clear();
            activeGain = null;
        };
    });
</script>
