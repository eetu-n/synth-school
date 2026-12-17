<script lang="ts">
    import VSplitDiv from "$lib/components/ui/layout/VSplitDiv.svelte";
    import FilterDemo from "$lib/components/audio/FilterDemo.svelte";
    import { audioState } from "$lib/audio/framework/audioState.svelte";
    import Frequency from "$lib/components/ui/viz/Frequency.svelte";
    import ResponsiveText from "$lib/components/ui/text/ResponsiveText.svelte";

</script>

<VSplitDiv {leftSide} {rightSide} audioOverlay="right" />

{#snippet leftSide()}
    <h1>Sustain</h1>
    <p>
        The sustain level, unlike the other three parameters, is not measured in time, but level.
        A sustain of "1" or "100%" means that once the sound reaches the end of the attack, it stays at that level until the key is released.
        This of course means, that the decay time has no effect.
        If the sustain is at 0, then 
    </p>
{/snippet}

{#snippet rightSide()}
    <FilterDemo outputNode={audioState.preMasterNode} />
    <Frequency inputNode={audioState.preMasterNode} />
{/snippet}
