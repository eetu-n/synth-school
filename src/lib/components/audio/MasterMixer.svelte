<script lang="ts">
    import { audioState } from "$lib/audio/framework/audioState.svelte";
    import { setSmoothParam } from "$lib/audio/framework/audioParam";
    import HSlider from "$lib/components/ui/inputs/HSlider.svelte";

    import mutedIcon from "$lib/assets/volume-mute.svg?raw";
    import volumeLowIcon from "$lib/assets/volume-low.svg?raw";
    import volumeMidIcon from "$lib/assets/volume-mid.svg?raw";
    import volumeHighIcon from "$lib/assets/volume-high.svg?raw";

    function handleGainChange() {
        audioState.masterMuted = audioState.masterGain === 0;
    }

    $effect(() => {
        const master = audioState.masterNode;
        if (!master?.audioNode) return;
        setSmoothParam(
            master.audioNode.gain,
            audioState.masterMuted ? 0 : audioState.masterGain,
            master.context,
        );
    });
</script>

<div class="flex items-center">
    <button
        class="bg-transparent border-none text-xl cursor-pointer ml-1 sm:ml-4 p-0 w-[1.5em] h-[1.5em] inline-flex items-center justify-start min-h-0 text-gray-300 hover:text-white transition-colors fill-current"
        onclick={() => (audioState.masterMuted = !audioState.masterMuted)}
        aria-label={audioState.masterMuted ? "Unmute audio" : "Mute audio"}
    >
        <span class="w-[1em] h-[1em] block [&>svg]:w-full [&>svg]:h-full [&>svg]:block">
            {#if audioState.masterMuted}
                {@html mutedIcon}
            {:else if audioState.masterGain < 0.2}
                {@html volumeLowIcon}
            {:else if audioState.masterGain > 0.8}
                {@html volumeHighIcon}
            {:else}
                {@html volumeMidIcon}
            {/if}
        </span>
    </button>
    <div class="hidden sm:block">
        <HSlider oninput={handleGainChange} bind:value={audioState.masterGain} class="header-slider" />
    </div>
</div>
