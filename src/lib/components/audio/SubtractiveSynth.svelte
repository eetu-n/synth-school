<script lang="ts">
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import type { OscWaveform } from "$lib/audio/nodes/OscNode";
    import { DEFAULT_SYNTH_PARAMS, type SynthParams } from "$lib/audio/synthParams";
    import SubtractiveVoice from "$lib/components/audio/SubtractiveVoice.svelte";
    import GateButton from "$lib/components/ui/inputs/GateButton.svelte";
    import Knob from "$lib/components/ui/inputs/Knob.svelte";
    import Radio from "$lib/components/ui/inputs/Radio.svelte";

    let {
        outputNode,
        params = $bindable<SynthParams>({ ...DEFAULT_SYNTH_PARAMS })
    }: {
        outputNode?: RoutedAudioNode | null;
        params?: SynthParams;
    } = $props();

    let gate = $state(false);
</script>

<SubtractiveVoice
    {outputNode}
    {params}
    {gate}
/>

<div class="flex flex-col gap-8 p-8 bg-base-200 rounded-2xl shadow-xl border border-base-300 max-w-4xl mx-auto">
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <!-- Left Column: Oscillator & Filter -->
        <div class="flex flex-col gap-8">
            <!-- Oscillator Section -->
            <section class="flex flex-col gap-2 p-4 bg-base-100 rounded-xl border border-base-300 shadow-sm">
                <h3 class="text-[11px] font-black uppercase tracking-widest text-base-content/40 border-b border-base-200 leading-none pb-1">
                    Oscillator
                </h3>

                <div class="flex flex-wrap items-center gap-8">
                    <Radio
                        label="Waveform"
                        options={[
                            { label: "Sawtooth", value: "sawtooth" satisfies OscWaveform },
                            { label: "Square", value: "square" satisfies OscWaveform },
                            { label: "Triangle", value: "triangle" satisfies OscWaveform }
                        ]}
                        bind:value={params.waveform}
                    />

                    <Knob label="Frequency" bind:value={params.frequency} min={20} max={10000} step={1} size={80} scale="log" unit="Hz" />
                    <Knob label="Gain" bind:value={params.gain} min={0} max={1} step={0.01} size={60} />
                </div>
            </section>

            <section class="flex flex-col gap-2 p-4 bg-base-100 rounded-xl border border-base-300 shadow-sm">
                <h3 class="text-[11px] font-black uppercase tracking-widest text-base-content/40 border-b border-base-200 leading-none pb-1">
                    Filter
                </h3>
                <div class="flex flex-wrap gap-8 justify-around">
                    <Knob label="Cutoff" bind:value={params.cutoff} min={20} max={20000} step={1} size={80} scale="log" unit="Hz" />
                    <Knob label="Resonance" bind:value={params.resonance} min={0.1} max={10} step={0.01} size={80} />
                </div>
            </section>
        </div>

        <!-- Right Column: Envelope & Gate -->
        <div class="flex flex-col gap-8">
            <section class="flex flex-col gap-2 p-4 bg-base-100 rounded-xl border border-base-300 shadow-sm h-full">
                <h3 class="text-[11px] font-black uppercase tracking-widest text-base-content/40 border-b border-base-200 leading-none pb-1">
                    Envelope (ADSR)
                </h3>
                <div class="grid grid-cols-2 gap-y-8 gap-x-4 justify-items-center">
                    <Knob label="Attack" bind:value={params.attack} min={0} max={5000} step={1} size={70} scale="exp" exponent={2.32} unit="ms" />
                    <Knob label="Decay" bind:value={params.decay} min={0} max={5000} step={1} size={70} scale="exp" exponent={2.32} unit="ms" />
                    <Knob label="Sustain" bind:value={params.sustain} min={0} max={1} step={0.01} size={70} />
                    <Knob label="Release" bind:value={params.release} min={0} max={5000} step={1} size={70} scale="exp" exponent={2.32} unit="ms" />
                </div>
            </section>

            <!-- Control Section -->
            <section class="flex flex-col items-center justify-center p-4 bg-primary/5 rounded-xl border-2 border-primary/20">
                <GateButton
                    bind:gate
                    pad
                    label="GATE"
                    activeLabel="HOLD"
                />
            </section>
        </div>
    </div>
</div>
