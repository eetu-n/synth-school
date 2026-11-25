<script lang="ts">
    import VSplitDiv from "$lib/components/ui/layout/VSplitDiv.svelte";
    import type FaustNode from "$lib/audio/framework/FaustNode";

    let noiseNode = $state<FaustNode | null>(null);
</script>

<VSplitDiv {leftSide} {rightSide} audioOverlay="neither"/>

{#snippet leftSide()}
    <h1>Rate</h1>
    <p>
        The <b>rate</b> or <b>frequency</b> of an LFO is the time it takes for it to go from its maximum to minimum value and back.
        This can be expressed in either Hz like with audio-rate oscillators, or you might sometimes see just a fraction.
        This is when the LFO rate is synced to the <i>tempo</i> of the project/patch, and is then a note length.
    </p>
{/snippet}

{#snippet rightSide()}
Ha haa
{/snippet}
