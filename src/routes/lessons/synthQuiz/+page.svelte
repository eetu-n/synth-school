<script lang="ts">
    import { audioState } from "$lib/audio/framework/audioState.svelte";
    import AudioOverlay from "$lib/components/ui/layout/AudioOverlay.svelte";
    import SynthMatchQuiz from "$lib/components/quiz/SynthMatchQuiz.svelte";

</script>

<AudioOverlay>
    <SynthMatchQuiz outputNode={audioState.preMasterNode}
        frequency={440}
    />
</AudioOverlay>