<script lang="ts">
    import type { OscWaveform } from "$lib/audio/nodes/OscNode";
    import { DEFAULT_SYNTH_PARAMS, type SynthParams } from "$lib/audio/synthParams";
    import StaticSubtractiveSynth from "$lib/components/audio/StaticSubtractiveSynth.svelte";
    import SubtractiveSynth from "$lib/components/audio/SubtractiveSynth.svelte";
    import ParameterMatchQuiz from "$lib/components/quiz/ParameterMatchQuiz.svelte";
    import { randomBetween } from "$lib/quiz/matching";
    import type {
        ParameterMatchQuizProps,
        ParameterSpec,
        QuizQuestionContent
    } from "$lib/quiz/types";

    type NumericSynthParamKey = Exclude<keyof SynthParams, "waveform">;

    interface Props
        extends Omit<
            ParameterMatchQuizProps,
            "question" | "parameters" | "actuals" | "example" | "controls"
        > {
        question?: QuizQuestionContent;
        target?: Partial<SynthParams>;
        tolerances?: Partial<Record<NumericSynthParamKey, number>>;
    }

    const QUIZ_WAVEFORMS: readonly OscWaveform[] = ["sawtooth", "square", "triangle"];

    const initialRandoms: SynthParams = {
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

    const DEFAULT_TOLERANCES: Record<NumericSynthParamKey, number> = {
        frequency: 20,
        cutoff: 200,
        resonance: 0.5,
        gain: 0.1,
        attack: 100,
        decay: 150,
        sustain: 0.15,
        release: 200
    };

    const PARAMETER_LABELS: Record<NumericSynthParamKey, string> = {
        frequency: "Frequency",
        cutoff: "Cutoff",
        resonance: "Resonance",
        gain: "Gain",
        attack: "Attack",
        decay: "Decay",
        sustain: "Sustain",
        release: "Release"
    };

    const NUMERIC_PARAM_KEYS = Object.keys(DEFAULT_TOLERANCES) as NumericSynthParamKey[];

    let {
        question = "Try to match the sound of the target synthesizer by adjusting the controls.",
        target,
        tolerances,
        audioMode = "audible",
        audioOverlay = "both",
        ...quizProps
    }: Props = $props();

    let currentParams = $state<SynthParams>({ ...DEFAULT_SYNTH_PARAMS });

    const resolvedTarget = $derived<SynthParams>({
        ...initialRandoms,
        ...target
    });

    const resolvedTolerances = $derived<Record<NumericSynthParamKey, number>>({
        ...DEFAULT_TOLERANCES,
        ...tolerances
    });

    const parameters = $derived<ParameterSpec<any>[]>([
        { key: "waveform", label: "Waveform", target: resolvedTarget.waveform, mode: "exact" },
        ...NUMERIC_PARAM_KEYS.map((key) => ({
            key,
            label: PARAMETER_LABELS[key],
            target: resolvedTarget[key],
            tolerance: resolvedTolerances[key]
        }))
    ]);
</script>

<ParameterMatchQuiz
    {question}
    {parameters}
    actuals={currentParams}
    {audioMode}
    {audioOverlay}
    {...quizProps}
>
    {#snippet example()}
        <StaticSubtractiveSynth params={resolvedTarget} />
    {/snippet}

    {#snippet controls()}
        <div class="py-4 w-full">
            <SubtractiveSynth bind:params={currentParams} />
        </div>
    {/snippet}
</ParameterMatchQuiz>
