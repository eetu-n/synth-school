<script lang="ts">
    import { onDestroy, untrack } from "svelte";
    import { SvelteMap } from "svelte/reactivity";
    import type EnvelopeNode from "$lib/audio/nodes/EnvelopeNode";
    import type OscNode from "$lib/audio/nodes/OscNode";
    import type { OscWaveform } from "$lib/audio/nodes/OscNode";
    import type VcaNode from "$lib/audio/nodes/VcaNode";
    import Sequencer from "$lib/audio/sequencer";
    import Envelope from "$lib/components/audio/nodes/Envelope.svelte";
    import Osc from "$lib/components/audio/nodes/Osc.svelte";
    import Vca from "$lib/components/audio/nodes/Vca.svelte";
    import MultipleChoice from "$lib/components/quiz/MultipleChoice.svelte";
    import Frequency from "$lib/components/ui/viz/Frequency.svelte";
    import Scope from "$lib/components/ui/viz/Scope.svelte";
    import { shuffleItems } from "$lib/quiz/matching";
    import type {
        MultipleChoiceBodyContext,
        MultipleChoiceOption,
        MultipleChoiceProps
    } from "$lib/quiz/types";

    interface Props
        extends Omit<
            MultipleChoiceProps<OscWaveform>,
            "options" | "generateRound" | "optionView" | "extra" | "children" | "interactiveOptions"
        > {
        waveforms?: readonly OscWaveform[];
        target?: OscWaveform;
        includeAllWaveforms?: boolean;
        showScope?: boolean;
        showFrequency?: boolean;
        playLabel?: string;
    }

    const DEFAULT_WAVEFORMS: readonly OscWaveform[] = ["sine", "triangle", "sawtooth", "square"];
    const WAVEFORM_LABELS: Record<OscWaveform, string> = {
        sine: "Sine",
        triangle: "Triangle",
        sawtooth: "Sawtooth",
        square: "Square"
    };

    let {
        question = "TODO",
        waveforms = DEFAULT_WAVEFORMS,
        target,
        includeAllWaveforms = false,
        showScope = false,
        showFrequency = false,
        playLabel = "Play",
        questionCount = 1,
        requireStreak = false,
        audioMode = "audible",
        shuffleAnswers = false,
        compactOptions = true,
        currentRound = $bindable(0),
        onIncorrect,
        ...quizProps
    }: Props = $props();

    const activeWaveforms = $derived.by(() => {
        const unique = Array.from(new Set(waveforms));
        return unique.length > 0 ? unique : [...DEFAULT_WAVEFORMS];
    });

    const effectiveQuestionCount = $derived(
        includeAllWaveforms && !target
            ? Math.max(Math.max(1, Math.floor(questionCount)), activeWaveforms.length)
            : questionCount
    );

    const roundState = $derived.by(() => {
        const pool = activeWaveforms;
        const fixedTarget = target;
        const includeAll = includeAllWaveforms;
        const targets = new SvelteMap<number, OscWaveform>();
        let bag: OscWaveform[] = [];

        function refillBag(avoid?: OscWaveform) {
            const next = shuffleItems(pool);
            if (avoid && next.length > 1 && next[0] === avoid) {
                const swapIdx = 1 + Math.floor(Math.random() * (next.length - 1));
                [next[0], next[swapIdx]] = [next[swapIdx], next[0]];
            }
            bag = next;
        }

        function pickTarget(roundIndex: number): OscWaveform {
            if (fixedTarget) return fixedTarget;
            const prev = untrack(() => targets.get(roundIndex - 1));
            if (includeAll) {
                if (bag.length === 0) {
                    refillBag(prev);
                }
                return bag.shift() ?? pool[0];
            }
            const candidates =
                prev && pool.length > 1 ? pool.filter((w) => w !== prev) : pool;
            return candidates[Math.floor(Math.random() * candidates.length)];
        }

        function generateRound(roundIndex: number): MultipleChoiceOption<OscWaveform>[] {
            let chosen = untrack(() => targets.get(roundIndex));
            if (!chosen) {
                chosen = pickTarget(roundIndex);
                targets.set(roundIndex, chosen);
            }
            return pool.map((wave) => ({
                id: wave,
                label: WAVEFORM_LABELS[wave],
                value: wave,
                isCorrect: wave === chosen
            }));
        }

        function getTarget(roundIndex: number): OscWaveform {
            return targets.get(roundIndex) ?? pool[0];
        }

        function resetBag() {
            bag = [];
        }

        return { generateRound, getTarget, resetBag };
    });

    let oscNode = $state<OscNode | null>(null);
    let envNode = $state<EnvelopeNode | null>(null);
    let envVcaNode = $state<VcaNode | null>(null);
    let levelVcaNode = $state<VcaNode | null>(null);
    let isPlaying = $state(false);
    let playEndTimer: ReturnType<typeof setTimeout> | null = null;

    const sequencer = $derived(
        oscNode && envNode ? new Sequencer(oscNode.context, oscNode, envNode) : null
    );
    const activeWaveform = $derived(roundState.getTarget(currentRound));

    function clearPlayTimer() {
        if (playEndTimer !== null) {
            clearTimeout(playEndTimer);
            playEndTimer = null;
        }
    }

    function stopMelody() {
        clearPlayTimer();
        sequencer?.stop();
        isPlaying = false;
    }

    function togglePlay() {
        if (!sequencer || !oscNode) return;
        if (isPlaying) {
            stopMelody();
            return;
        }
        clearPlayTimer();
        sequencer.playRandom();
        const notes = sequencer.getScheduledNotes();
        if (notes.length === 0) {
            isPlaying = false;
            return;
        }
        isPlaying = true;
        const lastEndTime = notes[notes.length - 1].endTime;
        const remainingMs = Math.max(0, (lastEndTime - oscNode.context.currentTime) * 1000) + 40;
        playEndTimer = setTimeout(() => {
            playEndTimer = null;
            isPlaying = false;
        }, remainingMs);
    }

    function handleIncorrect(selected: MultipleChoiceOption<OscWaveform>) {
        if (requireStreak && includeAllWaveforms) {
            roundState.resetBag();
        }
        onIncorrect?.(selected);
    }

    $effect(() => {
        void currentRound;
        void roundState;
        untrack(() => stopMelody());
    });

    onDestroy(() => {
        clearPlayTimer();
        sequencer?.stop();
    });
</script>

{#snippet renderBodyTop({ outputNode }: MultipleChoiceBodyContext)}
    <Osc name="waveformQuizOsc" type={activeWaveform} bind:node={oscNode} outputNode={envVcaNode} />
    <Vca name="waveformQuizEnvVca" gain={0} bind:node={envVcaNode} outputNode={levelVcaNode} />
    <Envelope
        name="waveformQuizEnv"
        attack={5}
        decay={5}
        sustain={1}
        release={15}
        targetParam={envVcaNode?.gainParam ?? null}
        bind:node={envNode}
    />
    <Vca name="waveformQuizLevel" gain={0.3} bind:node={levelVcaNode} {outputNode} />

    <div class="flex justify-center">
        <button
            type="button"
            onclick={togglePlay}
            disabled={!sequencer}
            class="btn btn-primary px-8 py-2.5 text-base shadow-md"
        >
            {isPlaying ? "Stop" : playLabel}
        </button>
    </div>
{/snippet}

{#snippet vizExtra({ outputNode }: MultipleChoiceBodyContext)}
    <div class={showScope && showFrequency ? "grid grid-cols-1 md:grid-cols-2 gap-4" : "w-full"}>
        {#if showScope}
            <Scope inputNode={levelVcaNode ?? outputNode} />
        {/if}
        {#if showFrequency}
            <Frequency inputNode={levelVcaNode ?? outputNode} />
        {/if}
    </div>
{/snippet}

<MultipleChoice
    {...quizProps}
    {question}
    generateRound={roundState.generateRound}
    questionCount={effectiveQuestionCount}
    {requireStreak}
    {audioMode}
    {shuffleAnswers}
    {compactOptions}
    interactiveOptions={false}
    onIncorrect={handleIncorrect}
    bind:currentRound
    children={renderBodyTop}
    extra={showScope || showFrequency ? vizExtra : undefined}
/>
