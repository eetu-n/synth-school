<script lang="ts">
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import type CascadingFilterNode from "$lib/audio/nodes/CascadingFilterNode";
    import type EnvelopeNode from "$lib/audio/nodes/EnvelopeNode";
    import type OscNode from "$lib/audio/nodes/OscNode";
    import type { OscWaveform } from "$lib/audio/nodes/OscNode";
    import type VcaNode from "$lib/audio/nodes/VcaNode";
    import { DEFAULT_SYNTH_PARAMS, type SynthParams } from "$lib/audio/synthParams";
    import Envelope from "$lib/components/audio/nodes/Envelope.svelte";
    import Filter from "$lib/components/audio/nodes/Filter.svelte";
    import Osc from "$lib/components/audio/nodes/Osc.svelte";
    import Vca from "$lib/components/audio/nodes/Vca.svelte";

    let {
        outputNode,
        node = $bindable<RoutedAudioNode | null>(null),
        oscNode = $bindable<OscNode | null>(null),
        envNode = $bindable<EnvelopeNode | null>(null),
        params,
        waveform,
        freq,
        gain,
        cutoff,
        resonance,
        slope = 1,
        attack,
        decay,
        sustain,
        release,
        gate = false
    }: {
        outputNode?: RoutedAudioNode | null;
        node?: RoutedAudioNode | null;
        oscNode?: OscNode | null;
        envNode?: EnvelopeNode | null;
        params?: Partial<SynthParams>;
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

    const resolvedWaveform = $derived(waveform ?? params?.waveform ?? DEFAULT_SYNTH_PARAMS.waveform);
    const resolvedFreq = $derived(freq ?? params?.frequency ?? DEFAULT_SYNTH_PARAMS.frequency);
    const resolvedGain = $derived(gain ?? params?.gain ?? DEFAULT_SYNTH_PARAMS.gain);
    const resolvedCutoff = $derived(cutoff ?? params?.cutoff ?? DEFAULT_SYNTH_PARAMS.cutoff);
    const resolvedResonance = $derived(resonance ?? params?.resonance ?? DEFAULT_SYNTH_PARAMS.resonance);
    const resolvedAttack = $derived(attack ?? params?.attack ?? DEFAULT_SYNTH_PARAMS.attack);
    const resolvedDecay = $derived(decay ?? params?.decay ?? DEFAULT_SYNTH_PARAMS.decay);
    const resolvedSustain = $derived(sustain ?? params?.sustain ?? DEFAULT_SYNTH_PARAMS.sustain);
    const resolvedRelease = $derived(release ?? params?.release ?? DEFAULT_SYNTH_PARAMS.release);

    // Convert linear Q (0.1..10) used by Faust's resonlp into BiquadFilter lowpass Q in dB.
    let qDb = $derived(20 * Math.log10(Math.max(0.1, resolvedResonance)));

    let filterNode = $state<CascadingFilterNode | null>(null);
    let envVcaNode = $state<VcaNode | null>(null);
    let levelVcaNode = $state<VcaNode | null>(null);

    $effect(() => {
        node = levelVcaNode;
    });
</script>

<Osc type={resolvedWaveform} frequency={resolvedFreq} bind:node={oscNode} outputNode={filterNode} />
<Filter
    cutoff={resolvedCutoff}
    q={qDb}
    type="lowpass"
    {slope}
    smooth={true}
    bind:node={filterNode}
    outputNode={envVcaNode}
/>
<Vca gain={0} bind:node={envVcaNode} outputNode={levelVcaNode} />
<Envelope
    attack={resolvedAttack}
    decay={resolvedDecay}
    sustain={resolvedSustain}
    release={resolvedRelease}
    {gate}
    bind:node={envNode}
    targetParam={envVcaNode?.gainParam ?? null}
/>
<Vca gain={resolvedGain * 0.5} bind:node={levelVcaNode} {outputNode} />
