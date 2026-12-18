<script lang="ts">
    import { useAudioNode, type AudioNodeTargets } from "$lib/audio/framework/useAudioNode.svelte";
    import NoiseNode from "$lib/audio/nodes/NoiseNode";

    let {
        name = "noise",
        playing = false,
        gain,
        outputNode,
        node = $bindable<NoiseNode | null>(null)
    }: {
        name?: string;
        playing?: boolean;
        gain?: number;
        outputNode?: AudioNodeTargets;
        node?: NoiseNode | null;
    } = $props();

    const audio = useAudioNode((ctx) => new NoiseNode(name, ctx), () => outputNode);

    $effect(() => {
        node = audio.current;
    });

    $effect(() => {
        if (gain !== undefined) {
            audio.current?.setGain(gain);
        } else {
            audio.current?.setPlaying(playing);
        }
    });
</script>
