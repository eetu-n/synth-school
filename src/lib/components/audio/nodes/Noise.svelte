<script lang="ts">
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import { useAudioNode } from "$lib/audio/framework/useAudioNode.svelte";
    import NoiseNode from "$lib/audio/nodes/NoiseNode";

    let {
        name = "noise",
        playing = false,
        outputNode,
        node = $bindable<NoiseNode | null>(null)
    }: {
        name?: string;
        playing?: boolean;
        outputNode?: RoutedAudioNode | null;
        node?: NoiseNode | null;
    } = $props();

    const audio = useAudioNode((ctx) => new NoiseNode(name, ctx), () => outputNode);

    $effect(() => {
        node = audio.current;
    });

    $effect(() => {
        audio.current?.setPlaying(playing);
    });
</script>
