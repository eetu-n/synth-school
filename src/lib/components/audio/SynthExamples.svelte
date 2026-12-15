<script lang="ts">
  import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
  import type EnvelopeNode from "$lib/audio/nodes/EnvelopeNode";
  import type OscNode from "$lib/audio/nodes/OscNode";
  import type { OscWaveform } from "$lib/audio/nodes/OscNode";
  import type VcaNode from "$lib/audio/nodes/VcaNode";
  import Sequencer from "$lib/audio/sequencer";
  import SubtractiveVoice from "$lib/components/audio/SubtractiveVoice.svelte";
  import Vca from "$lib/components/audio/nodes/Vca.svelte";
  import GateButton from "$lib/components/ui/inputs/GateButton.svelte";

  const EXAMPLES: ReadonlyArray<{ label: string; wave: OscWaveform }> = [
    { label: "Sawtooth", wave: "sawtooth" },
    { label: "Square", wave: "square" },
    { label: "Triangle", wave: "triangle" },
    { label: "Sine", wave: "sine" },
  ];

  let {
    outputNode = null,
    node = $bindable<RoutedAudioNode | null>(null),
    sequencer = $bindable<Sequencer | null>(null),
  }: {
    outputNode?: RoutedAudioNode | null;
    node?: RoutedAudioNode | null;
    sequencer?: Sequencer | null;
  } = $props();

  let activeWave = $state<OscWaveform>("sawtooth");
  let mixerNode = $state<VcaNode | null>(null);
  let voices = $state<Record<OscWaveform, { osc: OscNode | null; env: EnvelopeNode | null }>>({
    sawtooth: { osc: null, env: null },
    square: { osc: null, env: null },
    triangle: { osc: null, env: null },
    sine: { osc: null, env: null },
  });

  function createVoiceSequencer(voice: { osc: OscNode | null; env: EnvelopeNode | null }): Sequencer | null {
    return voice.osc && voice.env ? new Sequencer(voice.osc.context, voice.osc, voice.env) : null;
  }

  const sequencers = $derived<Record<OscWaveform, Sequencer | null>>({
    sawtooth: createVoiceSequencer(voices.sawtooth),
    square: createVoiceSequencer(voices.square),
    triangle: createVoiceSequencer(voices.triangle),
    sine: createVoiceSequencer(voices.sine),
  });

  $effect(() => {
    node = mixerNode;
  });

  $effect(() => {
    sequencer = sequencers[activeWave];
  });

  function handleGate(wave: OscWaveform, active: boolean) {
    if (!active) return;
    if (activeWave !== wave) {
      sequencers[activeWave]?.stop();
      activeWave = wave;
    }
    sequencers[wave]?.play();
  }
</script>

<Vca name="synthExamples" gain={1} bind:node={mixerNode} {outputNode} />

{#each EXAMPLES as { wave } (wave)}
  <SubtractiveVoice
    waveform={wave}
    slope={0}
    gain={0.4}
    attack={5}
    decay={5}
    sustain={1}
    release={15}
    outputNode={mixerNode}
    bind:oscNode={voices[wave].osc}
    bind:envNode={voices[wave].env}
  />
{/each}

<div class="flex flex-col gap-8">
  <div class="flex flex-wrap gap-4 justify-center">
    {#each EXAMPLES as { label, wave } (wave)}
      <GateButton onGate={(active) => handleGate(wave, active)}>
        {label}
      </GateButton>
    {/each}
  </div>
</div>
