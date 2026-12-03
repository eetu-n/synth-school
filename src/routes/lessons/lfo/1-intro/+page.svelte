<script lang="ts">
    import VSplitDiv from "$lib/components/ui/layout/VSplitDiv.svelte";
    import LfoDemo from "$lib/components/audio/LfoDemo.svelte";
    import RouterNode from "$lib/audio/framework/RouterNode";
    import { audioState } from "$lib/audio/framework/audioState.svelte";
</script>

<VSplitDiv {leftSide} {rightSide} audioOverlay="right"/>

{#snippet leftSide()}
    <h1>LFOs</h1>
    <p>
        Lfos, or Low Frequency Oscillators, is the name used for oscillators used in automation, not in creating sound.
        <br />
        For instance, <i>vibrato</i> in digital instruments is just an LFO affecting pitch. 
        <br />
        The most common parameters for an LFO are the <b>rate</b>, <b>depth</b>, and <b>shape</b>.
        <br />
        You're already familiar with the oscillator <b>shapes</b> from the oscillators lesson. <!--TODO: Link or popup?-->
    </p>
{/snippet}

{#snippet rightSide()}
    <LfoDemo outputNode={audioState.preMasterNode as RouterNode} />
{/snippet}
