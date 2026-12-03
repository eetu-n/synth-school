<script lang="ts">
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import lickAbc from "$lib/audio/melodies/lick.abc?raw";
    import type EnvelopeNode from "$lib/audio/nodes/EnvelopeNode";
    import type OscNode from "$lib/audio/nodes/OscNode";
    import type { OscWaveform } from "$lib/audio/nodes/OscNode";
    import Sequencer from "$lib/audio/sequencer";
    import SubtractiveVoice from "$lib/components/audio/SubtractiveVoice.svelte";
    import Lfo from "$lib/components/audio/nodes/Lfo.svelte";
    import GateButton from "$lib/components/ui/inputs/GateButton.svelte";
    import HSlider from "$lib/components/ui/inputs/HSlider.svelte";
    import Pitch from "$lib/components/ui/viz/Pitch.svelte";

    let {
        outputNode = null,
        node = $bindable<RoutedAudioNode<any> | null>(null),
        rate = $bindable(5),
        depth = $bindable(50),
        shape = "sine",
        waveform = "sawtooth",
        slope = 1,
        buttonLabel = "Play"
    }: {
        outputNode?: RoutedAudioNode<any> | null;
        node?: RoutedAudioNode<any> | null;
        rate?: number;
        depth?: number;
        shape?: OscWaveform;
        waveform?: OscWaveform;
        slope?: number;
        buttonLabel?: string;
    } = $props();

    let oscNode = $state<OscNode | null>(null);
    let envNode = $state<EnvelopeNode | null>(null);

    function handleGate(active: boolean) {
        if (!active || !oscNode || !envNode) return;
        new Sequencer(oscNode.context, oscNode, envNode).play(lickAbc);
    }
</script>

<SubtractiveVoice
    {outputNode}
    bind:node
    bind:oscNode
    bind:envNode
    {waveform}
    {slope}
    cutoff={2000}
    resonance={0.5}
    gain={0.5}
    attack={5}
    decay={5}
    sustain={1}
    release={15}
/>

<Lfo
    {shape}
    {rate}
    interval={[-depth, depth]}
    targetParam={oscNode?.detuneParam ?? null}
/>

<div class="flex flex-col gap-6 p-6 bg-base-200 rounded-2xl shadow-xl border border-base-300 max-w-2xl mx-auto w-full">
    <section class="flex flex-col gap-4 p-4 bg-base-100 rounded-xl border border-base-300 shadow-sm">
        <div class="flex flex-col gap-2">
            <div class="flex justify-between items-center">
                <label for="lfo-rate" class="text-sm font-medium">Rate</label>
                <span class="text-xs font-mono">{rate.toFixed(1)} Hz</span>
            </div>
            <HSlider
                id="lfo-rate"
                bind:value={rate}
                min={0.1}
                max={20}
                step={0.1}
                width="100%"
            />
        </div>

        <div class="flex flex-col gap-2">
            <div class="flex justify-between items-center">
                <label for="lfo-depth" class="text-sm font-medium">Depth</label>
                <span class="text-xs font-mono">{depth} cents</span>
            </div>
            <HSlider
                id="lfo-depth"
                bind:value={depth}
                min={0}
                max={200}
                step={1}
                width="100%"
            />
        </div>
    </section>

    <GateButton
        pad
        label={buttonLabel}
        onGate={handleGate}
    />
</div>

<Pitch {oscNode} envelopeNode={envNode} minHz={200} maxHz={523.25} />
