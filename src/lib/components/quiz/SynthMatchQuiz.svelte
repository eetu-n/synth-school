<script lang="ts">
    import type { Snippet } from "svelte";
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import type { OscWaveform } from "$lib/audio/nodes/OscNode";
    import StaticSubtractiveSynth from "$lib/components/audio/StaticSubtractiveSynth.svelte";
    import SubtractiveSynth from "$lib/components/audio/SubtractiveSynth.svelte";
    import ParameterMatchQuiz from "$lib/components/quiz/ParameterMatchQuiz.svelte";
    import { randomBetween } from "$lib/quiz/matching";
    import type { ParameterSpec } from "$lib/quiz/types";

    interface Props {
        outputNode?: RoutedAudioNode<any> | null;
        question?: string | Snippet;
        prev?: string;
        next?: string;

        waveform?: OscWaveform;
        frequency?: number;
        cutoff?: number;
        resonance?: number;
        gain?: number;
        attack?: number;
        decay?: number;
        sustain?: number;
        release?: number;

        thresholdFreq?: number;
        thresholdCutoff?: number;
        thresholdResonance?: number;
        thresholdGain?: number;
        thresholdAttack?: number;
        thresholdDecay?: number;
        thresholdSustain?: number;
        thresholdRelease?: number;

        randomize?: boolean;
    }

    const QUIZ_WAVEFORMS: readonly OscWaveform[] = ["sawtooth", "square", "triangle"];

    const initialRandoms = {
        waveform: QUIZ_WAVEFORMS[Math.floor(Math.random() * QUIZ_WAVEFORMS.length)],
        frequency: randomBetween(200, 1200, 10),
        cutoff: randomBetween(400, 5000, 10),
        resonance: randomBetween(1, 6, 0.1),
        gain: 0.5,
        attack: randomBetween(5, 300, 1),
        decay: randomBetween(50, 400, 1),
        sustain: randomBetween(0.2, 0.8, 0.05),
        release: randomBetween(100, 1000, 1)
    };

    let {
        outputNode = null,
        question = "Try to match the sound of the target synthesizer by adjusting the controls.",
        prev,
        next,

        waveform = initialRandoms.waveform,
        frequency = initialRandoms.frequency,
        cutoff = initialRandoms.cutoff,
        resonance = initialRandoms.resonance,
        gain = initialRandoms.gain,
        attack = initialRandoms.attack,
        decay = initialRandoms.decay,
        sustain = initialRandoms.sustain,
        release = initialRandoms.release,

        thresholdFreq = 20,
        thresholdCutoff = 200,
        thresholdResonance = 0.5,
        thresholdGain = 0.1,
        thresholdAttack = 100,
        thresholdDecay = 150,
        thresholdSustain = 0.15,
        thresholdRelease = 200
    }: Props = $props();

    let currentParams = $state({
        waveform: "sawtooth" as OscWaveform,
        frequency: 440,
        cutoff: 2000,
        resonance: 0.5,
        gain: 0.5,
        attack: 10,
        decay: 100,
        sustain: 0.7,
        release: 100
    });

    const parameters = $derived<ParameterSpec<any>[]>([
        { key: "waveform", label: "Waveform", target: waveform, mode: "exact" },
        { key: "frequency", label: "Frequency", target: frequency, tolerance: thresholdFreq },
        { key: "cutoff", label: "Cutoff", target: cutoff, tolerance: thresholdCutoff },
        { key: "resonance", label: "Resonance", target: resonance, tolerance: thresholdResonance },
        { key: "gain", label: "Gain", target: gain, tolerance: thresholdGain },
        { key: "attack", label: "Attack", target: attack, tolerance: thresholdAttack },
        { key: "decay", label: "Decay", target: decay, tolerance: thresholdDecay },
        { key: "sustain", label: "Sustain", target: sustain, tolerance: thresholdSustain },
        { key: "release", label: "Release", target: release, tolerance: thresholdRelease }
    ]);
</script>

<ParameterMatchQuiz
    {question}
    {parameters}
    actuals={currentParams}
    audioMode="audible"
    audioOverlay="neither"
    {prev}
    {next}
>
    {#snippet example(ctx)}
        {@const targetOut = outputNode ?? ctx.outputNode}
        {#if targetOut}
            <StaticSubtractiveSynth
                outputNode={targetOut}
                {waveform}
                {frequency}
                {cutoff}
                {resonance}
                {gain}
                {attack}
                {decay}
                {sustain}
                {release}
            />
        {/if}
    {/snippet}

    {#snippet controls(ctx)}
        {@const userOut = outputNode ?? ctx.outputNode}
        {#if userOut}
            <div class="py-4 w-full">
                <SubtractiveSynth
                    outputNode={userOut}
                    bind:waveSelect={currentParams.waveform}
                    bind:freq={currentParams.frequency}
                    bind:cutoff={currentParams.cutoff}
                    bind:resonance={currentParams.resonance}
                    bind:gain={currentParams.gain}
                    bind:attack={currentParams.attack}
                    bind:decay={currentParams.decay}
                    bind:sustain={currentParams.sustain}
                    bind:release={currentParams.release}
                />
            </div>
        {/if}
    {/snippet}
</ParameterMatchQuiz>
