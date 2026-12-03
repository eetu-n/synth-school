<script lang="ts">
  import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
  import type { OscWaveform } from "$lib/audio/nodes/OscNode";
  import SubtractiveVoice from "$lib/components/audio/SubtractiveVoice.svelte";
  import GateButton from "$lib/components/ui/inputs/GateButton.svelte";

  let {
    outputNode,
    buttonLabel = 'TRIGGER',
    waveform = "sawtooth",
    frequency = 440,
    cutoff = 2000,
    resonance = 1.0,
    gain = 0.5,
    attack = 10,
    decay = 100,
    sustain = 0.7,
    release = 200
  }: { 
    outputNode: RoutedAudioNode<any> | null,
    buttonLabel?: string,
    waveform?: OscWaveform,
    frequency?: number,
    cutoff?: number,
    resonance?: number,
    gain?: number,
    attack?: number,
    decay?: number,
    sustain?: number,
    release?: number
  } = $props();

  let gate = $state(false);
</script>

<SubtractiveVoice
  {outputNode}
  {waveform}
  freq={frequency}
  {gain}
  {cutoff}
  {resonance}
  {attack}
  {decay}
  {sustain}
  {release}
  {gate}
/>
  
  <GateButton
    bind:gate
    pad
    class="h-32 shadow-xl group relative overflow-hidden"
  >
    <!-- Simple visual feedback glow -->
    {#if gate}
      <div class="absolute inset-0 bg-white/20 animate-pulse"></div>
    {/if}
    
    <div class="flex flex-col items-center gap-1">
      <span class="relative z-10">{gate ? 'HOLDING' : buttonLabel}</span>
    </div>
  </GateButton>
