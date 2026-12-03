<script lang="ts">
  import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
  import { useAudioNode } from "$lib/audio/framework/useAudioNode.svelte";
  import NoiseNode from "$lib/audio/nodes/NoiseNode";
  import Toggle from "$lib/components/ui/inputs/Toggle.svelte";

  let {
    outputNode = null,
    node = $bindable<RoutedAudioNode<any> | null>(null),
    isPlaying = $bindable(false),
  }: {
    outputNode?: RoutedAudioNode<any> | null;
    node?: RoutedAudioNode<any> | null;
    isPlaying?: boolean;
  } = $props();

  const audio = useAudioNode((ctx) => new NoiseNode("noise", ctx), () => outputNode);

  $effect(() => {
    node = audio.current;
  });

  $effect(() => {
    audio.current?.setPlaying(isPlaying);
  });
</script>

<div class="flex items-center justify-center p-2">
  <Toggle colored={true} bind:checked={isPlaying}>Play Noise</Toggle>
</div>
