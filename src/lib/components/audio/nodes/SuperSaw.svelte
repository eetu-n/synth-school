<script lang="ts">
    import { useAudioNode, type AudioNodeTargets } from "$lib/audio/framework/useAudioNode.svelte";
    import SuperSawNode from "$lib/audio/nodes/SuperSawNode";

    let {
        name = "supersaw",
        frequency = 220,
        voices = 7,
        spread = 25,
        outputNode,
        node = $bindable<SuperSawNode | null>(null)
    }: {
        name?: string;
        frequency?: number;
        voices?: number;
        spread?: number;
        outputNode?: AudioNodeTargets;
        node?: SuperSawNode | null;
    } = $props();

    const audio = useAudioNode(
        (ctx) => new SuperSawNode(name, ctx, { frequency, voices, spread }),
        () => outputNode
    );

    $effect(() => {
        node = audio.current;
    });

    $effect(() => {
        audio.current?.setFrequency(frequency);
    });

    $effect(() => {
        audio.current?.setVoices(voices);
    });

    $effect(() => {
        audio.current?.setSpread(spread);
    });
</script>
