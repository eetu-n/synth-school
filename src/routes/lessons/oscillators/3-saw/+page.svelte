<script lang="ts">
    import VSplitDiv from "$lib/components/ui/layout/VSplitDiv.svelte";
    import { audioState } from "$lib/audio/framework/audioState.svelte";
    import Scope from "$lib/components/ui/viz/Scope.svelte";
    import ResponsiveText from "$lib/components/ui/text/ResponsiveText.svelte";
    import Frequency from "$lib/components/ui/viz/Frequency.svelte";
    import SinSynth from "$lib/components/audio/SinSynth.svelte";

</script>

<VSplitDiv {leftSide} {rightSide} audioOverlay="right" />

{#snippet leftSide()}
    <h1>Sawtooth oscillator</h1>
    <p>
        Sawtooth waves are very common as lead sounds due to their bright, sharp sound. 
        <ResponsiveText mobileText="On the other tab" desktopText="On the right pane"/>, you can listen to both the basic sawtooth wave, as well as an example of a typical lead sound based on the saw.
    </p>
{/snippet}

{#snippet rightSide()}
    <SinSynth outputNode={audioState.preMasterNode} />
    <!-- <Scope inputNode={audioState.preMasterNode} /> -->
    <Frequency inputNode={audioState.preMasterNode} />
{/snippet}
