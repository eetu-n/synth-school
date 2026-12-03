<script lang="ts">
  import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
  import AdditiveWave from "$lib/components/audio/AdditiveWave.svelte";

  let {
    outputNode,
  }: { outputNode: RoutedAudioNode<any> | null } = $props();
</script>

<AdditiveWave {outputNode} waveType="triangle" showOddOnlyLabel={true} />
