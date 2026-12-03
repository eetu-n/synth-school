<script lang="ts">
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import type CascadingFilterNode from "$lib/audio/nodes/CascadingFilterNode";
    import type EnvelopeNode from "$lib/audio/nodes/EnvelopeNode";
    import type OscNode from "$lib/audio/nodes/OscNode";
    import type { OscWaveform } from "$lib/audio/nodes/OscNode";
    import type VcaNode from "$lib/audio/nodes/VcaNode";
    import Envelope from "$lib/components/audio/nodes/Envelope.svelte";
    import Filter from "$lib/components/audio/nodes/Filter.svelte";
    import Osc from "$lib/components/audio/nodes/Osc.svelte";
    import Vca from "$lib/components/audio/nodes/Vca.svelte";

    let {
        outputNode = null,
        node = $bindable<RoutedAudioNode<any> | null>(null),
        oscNode = $bindable<OscNode | null>(null),
        envNode = $bindable<EnvelopeNode | null>(null),
        waveform = "sawtooth",
        freq = 440,
        gain = 0.5,
        cutoff = 2000,
        resonance = 0.5,
        slope = 1,
        attack = 10,
        decay = 100,
        sustain = 0.7,
        release = 100,
        gate = false
    }: {
        outputNode?: RoutedAudioNode<any> | null;
        node?: RoutedAudioNode<any> | null;
        oscNode?: OscNode | null;
        envNode?: EnvelopeNode | null;
        waveform?: OscWaveform;
        freq?: number;
        gain?: number;
        cutoff?: number;
        resonance?: number;
        slope?: number;
        attack?: number;
        decay?: number;
        sustain?: number;
        release?: number;
        gate?: boolean;
    } = $props();

    // Convert linear Q (0.5..10) used by Faust's resonlp into BiquadFilter lowpass Q in dB.
    let qDb = $derived(20 * Math.log10(Math.max(0.5, resonance)));

    let filterNode = $state<CascadingFilterNode | null>(null);
    let envVcaNode = $state<VcaNode | null>(null);
    let levelVcaNode = $state<VcaNode | null>(null);

    $effect(() => {
        node = levelVcaNode;
    });
</script>

<Osc type={waveform} frequency={freq} bind:node={oscNode} outputNode={filterNode} />
<Filter
    {cutoff}
    q={qDb}
    type="lowpass"
    {slope}
    smooth={true}
    bind:node={filterNode}
    outputNode={envVcaNode}
/>
<Vca gain={0} bind:node={envVcaNode} outputNode={levelVcaNode} />
<Envelope
    {attack}
    {decay}
    {sustain}
    {release}
    {gate}
    bind:node={envNode}
    targetParam={envVcaNode?.gainParam ?? null}
/>
<Vca gain={gain * 0.5} bind:node={levelVcaNode} {outputNode} />
