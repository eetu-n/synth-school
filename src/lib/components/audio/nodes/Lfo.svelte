<script lang="ts">
    import { useAutomationNode, type AudioParamTargets } from "$lib/audio/framework/useAutomationNode.svelte";
    import LfoNode from "$lib/audio/nodes/LfoNode";
    import type { OscWaveform } from "$lib/audio/nodes/OscNode";

    let {
        name = "lfo",
        shape = "sine",
        rate = 1,
        interval = [-1, 1],
        sync = false,
        targetParam = null,
        node = $bindable<LfoNode | null>(null)
    }: {
        name?: string;
        shape?: OscWaveform;
        rate?: number;
        interval?: [number, number];
        sync?: boolean;
        targetParam?: AudioParamTargets;
        node?: LfoNode | null;
    } = $props();

    const audio = useAutomationNode(
        (ctx) =>
            new LfoNode(name, ctx, {
                shape,
                rate,
                interval: [interval[0], interval[1]],
                sync
            }),
        () => targetParam
    );

    $effect(() => {
        node = audio.current;
    });

    $effect(() => {
        audio.current?.setParams({
            shape,
            rate,
            interval: [interval[0], interval[1]],
            sync
        });
    });
</script>
