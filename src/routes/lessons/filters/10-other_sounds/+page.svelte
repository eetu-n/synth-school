<script lang="ts">
    import VSplitDiv from "$lib/components/ui/layout/VSplitDiv.svelte";
    import FilterDemo from "$lib/components/audio/FilterDemo.svelte";
    import { audioState } from "$lib/audio/framework/audioState.svelte";
    import Frequency from "$lib/components/ui/viz/Frequency.svelte";
    import SynthExamples from "$lib/components/audio/SynthExamples.svelte";
    import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import type Sequencer from "$lib/audio/sequencer";

    let lineData = $state<{ f: number, value: number }[]>([]);
    let synthNode = $state<RoutedAudioNode | null>(null);
    let synthSequencer = $state<Sequencer | null>(null);
</script>

<VSplitDiv {leftSide} {rightSide} audioOverlay="right" />

{#snippet leftSide()}
    <h1>With a synth</h1>
    <p>
        Here you can see how the filters affect the sound of the different oscillators you heard before.
        <i>Low pass filters</i> are very commonly applied especially to sawtooth synths, in order to soften the sound somewhat.
        <i>High pass filters</i> are less common, as the first thing they would cut out is the fundamental frequency being played.
        <br/><br/>
        The <i>midi follow</i> option has the filter follow the notes being played, so the filter cutoff is relative to the frequency of the note.
        Here, the knob has values in octaves, though sometimes you might see just an abstract "strength" parameter, meaning you still set a static frequency, but the note affects the actual cutoff frequency to a degree.
    </p>
{/snippet}

{#snippet rightSide()}
    <SynthExamples bind:node={synthNode} bind:sequencer={synthSequencer} />
    <FilterDemo
        inputNode={synthNode}
        outputNode={audioState.preMasterNode}
        enableCutoff={true}
        enableSlope={true}
        enableResonance={true}
        sequencer={synthSequencer}
        enableMidiFollow={true}
        bind:lineData
    />
    <Frequency inputNode={audioState.preMasterNode} {lineData} />
{/snippet}
