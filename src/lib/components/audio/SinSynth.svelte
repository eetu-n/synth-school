<script lang="ts">
  import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
  import type VcaNode from "$lib/audio/nodes/VcaNode";
  import Osc from "$lib/components/audio/nodes/Osc.svelte";
  import Vca from "$lib/components/audio/nodes/Vca.svelte";
  import HSlider from "$lib/components/ui/inputs/HSlider.svelte";

  let {
    outputNode,
  }: { outputNode: RoutedAudioNode<any> | null } = $props();

  let frequency = $state(500);
  let isPlaying = $state(false);
  let vcaNode = $state<VcaNode | null>(null);
</script>

<Osc type="sine" {frequency} outputNode={vcaNode} />
<Vca gain={isPlaying ? 0.5 : 0} bind:node={vcaNode} {outputNode} />

<div class="flex flex-col gap-4 p-4">
  <div class="flex flex-col gap-2">
    <div class="flex justify-between items-center">
      <label for="frequency" class="text-sm font-medium">Frequency</label>
      <span class="text-xs font-mono">{frequency} Hz</span>
    </div>
    <HSlider
      id="frequency"
      bind:value={frequency}
      min="1"
      max="4000"
      step="1"
      width="100%"
      onpointerdown={() => (isPlaying = true)}
      onpointerup={() => (isPlaying = false)}
      onpointerleave={() => (isPlaying = false)}
    />
  </div>
</div>
