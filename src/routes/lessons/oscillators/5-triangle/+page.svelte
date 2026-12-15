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
        Triangles, once again, sound even softer.
        You can often tell how rough a wave will sound based on its shape; a more angular / rough shape will sound sharper or harsher, where smoother waves will sound softer and smoother.
        Triangle waves are often used for bass sounds, if you're looking for the bass to not draw too much attention. 
        <ResponsiveText mobileText="On the other tab" desktopText="On the right pane"/>, you can listen to both the basic triangle wave, as well as an example of a typical bass sound based on the triangle.
    </p>
{/snippet}

{#snippet rightSide()}
    <SinSynth outputNode={audioState.preMasterNode} />
    <!-- <Scope inputNode={audioState.preMasterNode} /> -->
    <Frequency inputNode={audioState.preMasterNode} />
{/snippet}
