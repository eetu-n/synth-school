<script lang="ts">
    import { getAudioContext } from "$lib/audio/framework/audioContextManager";
    import { setSmoothParam } from "$lib/audio/framework/audioParam";
    import HSlider from "$lib/components/ui/inputs/HSlider.svelte";

    import mutedIcon from "$lib/assets/volume-mute.svg?raw";
    import volumeLowIcon from "$lib/assets/volume-low.svg?raw";
    import volumeMidIcon from "$lib/assets/volume-mid.svg?raw";
    import volumeHighIcon from "$lib/assets/volume-high.svg?raw";
    import RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
    import RouterNode from "$lib/audio/framework/RouterNode";

    let {
        masterNode = $bindable(),
        preNode = $bindable(),
        destinationNode = $bindable(),
    }: {
        masterNode: RoutedAudioNode<GainNode> | null;
        preNode: RouterNode | null;
        destinationNode: RoutedAudioNode<AudioDestinationNode> | null;
    } = $props();

    let gain = $state(0.9);
    let mute = $state(false);

    $effect(() => {
        let active = true;
        let localMaster: RoutedAudioNode<GainNode> | null = null;
        (async () => {
            const context = await getAudioContext();
            if (!active) return;

            const gainNode = context.createGain();
            gainNode.gain.setValueAtTime(mute ? 0 : gain, context.currentTime);
            localMaster = new RoutedAudioNode("master_mixer", context, gainNode);
            masterNode = localMaster;
            preNode = new RouterNode("pre_master_router", context);
            destinationNode = new RoutedAudioNode(
                "destination",
                context,
                context.destination,
            );

            preNode.connect(localMaster);
            localMaster.connect(destinationNode);
        })();

        return () => {
            active = false;
            localMaster?.destroy();
            masterNode = null;
            preNode = null;
            destinationNode = null;
        };
    });

    function handleGainChange() {
        mute = gain === 0;
    }

    $effect(() => {
        if (!masterNode?.audioNode) return;
        setSmoothParam(
            masterNode.audioNode.gain,
            mute ? 0 : gain,
            masterNode.context,
        );
    });
</script>

<div class="flex items-center">
    <button
        class="bg-transparent border-none text-xl cursor-pointer ml-1 sm:ml-4 p-0 w-[1.5em] h-[1.5em] inline-flex items-center justify-start min-h-0 text-gray-300 hover:text-white transition-colors fill-current"
        onclick={() => (mute = !mute)}
    >
        <span class="w-[1em] h-[1em] block [&>svg]:w-full [&>svg]:h-full [&>svg]:block">
            {#if mute}
                {@html mutedIcon}
            {:else if gain < 0.2}
                {@html volumeLowIcon}
            {:else if gain > 0.8}
                {@html volumeHighIcon}
            {:else}
                {@html volumeMidIcon}
            {/if}
        </span>
    </button>
    <div class="hidden sm:block">
        <HSlider oninput={handleGainChange} bind:value={gain} class="header-slider" />
    </div>
</div>
