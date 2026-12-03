<script lang="ts">
  import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
  import type VcaNode from "$lib/audio/nodes/VcaNode";
  import Osc from "$lib/components/audio/nodes/Osc.svelte";
  import Vca from "$lib/components/audio/nodes/Vca.svelte";

  let {
    outputNode,
    frequency = 1000,
    sampleRate = 2000,
    play = false,
  }: {
    outputNode: RoutedAudioNode<any> | null;
    frequency?: number;
    sampleRate?: number;
    play?: boolean;
  } = $props();

  function aliasedFreq(f: number, sr: number): number {
    const safeSr = Math.max(1, sr);
    const mod = (((f + safeSr / 2) % safeSr) + safeSr) % safeSr;
    return Math.abs(mod - safeSr / 2);
  }

  let aliased = $derived(aliasedFreq(frequency, sampleRate));
  let vcaNode = $state<VcaNode | null>(null);
</script>

<Osc type="sine" frequency={aliased} outputNode={vcaNode} />
<Vca gain={play ? 0.5 : 0} bind:node={vcaNode} {outputNode} />
