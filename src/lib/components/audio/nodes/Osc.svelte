<script lang="ts">
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import { useAudioNode } from "$lib/audio/framework/useAudioNode.svelte";
    import OscNode, { type OscWaveform } from "$lib/audio/nodes/OscNode";

    let {
        name = "osc",
        type = "sawtooth",
        frequency = 440,
        detune = 0,
        periodicWave = null,
        outputNode = null,
        node = $bindable<OscNode | null>(null)
    }: {
        name?: string;
        type?: OscWaveform;
        frequency?: number;
        detune?: number;
        periodicWave?: PeriodicWave | null;
        outputNode?: RoutedAudioNode<any> | null;
        node?: OscNode | null;
    } = $props();

    const audio = useAudioNode(
        (ctx) => new OscNode(name, ctx, { type, frequency, detune }),
        () => outputNode
    );

    $effect(() => {
        node = audio.current;
    });

    $effect(() => {
        const osc = audio.current;
        if (!osc) return;
        if (periodicWave) {
            osc.setPeriodicWave(periodicWave);
        } else {
            osc.setType(type);
        }
    });

    $effect(() => {
        audio.current?.setFrequency(frequency);
    });

    $effect(() => {
        audio.current?.setDetune(detune);
    });
</script>
