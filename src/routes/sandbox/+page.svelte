<script lang="ts">
    import ModularSynth from "$lib/components/modular/ModularSynth.svelte";
    import AudioOverlay from "$lib/components/ui/layout/AudioOverlay.svelte";
    import { DEFAULT_PATCH } from "$lib/modular/defaultPatch";
</script>

<svelte:head>
    <title>Sandbox — Synth School</title>
</svelte:head>

<div class="flex-grow flex flex-col min-h-0 h-full w-full">
    <AudioOverlay>
        <ModularSynth initialPatch={DEFAULT_PATCH} />
    </AudioOverlay>
</div>
