<script lang="ts">
  import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
  import type VcaNode from "$lib/audio/nodes/VcaNode";
  import Osc from "$lib/components/audio/nodes/Osc.svelte";
  import Vca from "$lib/components/audio/nodes/Vca.svelte";
  import { getAliasedFrequency } from "$lib/utils/aliasing";

  let {
    outputNode,
    frequency = 1000,
    sampleRate = 2000,
    play = false,
  }: {
    outputNode: RoutedAudioNode | null;
    frequency?: number;
    sampleRate?: number;
    play?: boolean;
  } = $props();

  let aliased = $derived(Math.abs(getAliasedFrequency(frequency, Math.max(1, sampleRate))));
  let vcaNode = $state<VcaNode | null>(null);
</script>

<Osc type="sine" frequency={aliased} outputNode={vcaNode} />
<Vca gain={play ? 0.5 : 0} bind:node={vcaNode} {outputNode} />
