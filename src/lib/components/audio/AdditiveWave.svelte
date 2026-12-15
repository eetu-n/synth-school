<script lang="ts">
  import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
  import { audioState } from "$lib/audio/framework/audioState.svelte";
  import type VcaNode from "$lib/audio/nodes/VcaNode";
  import {
    createAdditivePeriodicWave,
    type AdditiveWaveType,
  } from "$lib/audio/nodes/periodicWaves";
  import Osc from "$lib/components/audio/nodes/Osc.svelte";
  import Vca from "$lib/components/audio/nodes/Vca.svelte";
  import HSlider from "$lib/components/ui/inputs/HSlider.svelte";
  import Toggle from "$lib/components/ui/inputs/Toggle.svelte";

  let {
    outputNode,
    waveType,
  }: {
    outputNode: RoutedAudioNode | null;
    waveType: AdditiveWaveType;
  } = $props();

  let harmonicsEnd = $state(1);
  let isPlaying = $state(false);
  let vcaNode = $state<VcaNode | null>(null);
  let showOddOnlyLabel = $derived(waveType === "square" || waveType === "triangle");

  let periodicWave = $derived(
    audioState.context
      ? createAdditivePeriodicWave(audioState.context, waveType, harmonicsEnd)
      : null
  );
</script>

<Osc frequency={220} {periodicWave} outputNode={vcaNode} />
<Vca gain={isPlaying ? 0.4 : 0} bind:node={vcaNode} {outputNode} />

<div class="flex flex-col gap-6 p-4">
  <Toggle colored={true} bind:checked={isPlaying} label="Play" />

  <div class="flex flex-col gap-2">
    {#if showOddOnlyLabel}
      <div class="flex justify-between items-center">
        <label for="harmonics-range" class="text-sm font-medium">Harmonic Range (Odd only)</label>
        <span class="text-xs font-mono">{harmonicsEnd}</span>
      </div>
    {:else}
      <label for="harmonics-range" class="text-sm font-medium">Harmonic Range</label>
    {/if}
    <HSlider
      bind:value={harmonicsEnd}
      min={1}
      max={100}
      step={1}
      width="100%"
      onpointerdown={() => (isPlaying = true)}
      onpointerup={() => (isPlaying = false)}
    />
  </div>
</div>
