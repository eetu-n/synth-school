<script lang="ts">
  import { useAudioNode } from "$lib/audio/framework/useAudioNode.svelte";
  import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
  import Knob from "$lib/components/ui/inputs/Knob.svelte";
  import Radio from "$lib/components/ui/inputs/Radio.svelte";
  import Toggle from "$lib/components/ui/inputs/Toggle.svelte";
  import CascadingFilterNode from "$lib/audio/nodes/CascadingFilterNode";
  import { FilterResponseAnalyzer, type BandRegion, type FilterType } from "$lib/audio/nodes/FilterResponseAnalyzer";
  import { midiToHz } from "$lib/audio/abc";
  import type Sequencer from "$lib/audio/sequencer";

  let {
    inputNode = null,
    outputNode = null,
    filterNode = $bindable<CascadingFilterNode | null>(null),
    lineData = $bindable<{ f: number; value: number }[]>(),
    enableCutoff = false,
    enableResonance = false,
    enableSlope = false,
    showBands = false,
    bandRegions = $bindable<BandRegion[]>([]),
    sequencer = null,
    enableMidiFollow = false,
    midiFollow = $bindable(false),
  }: {
    inputNode?: RoutedAudioNode | null;
    outputNode?: RoutedAudioNode | null;
    filterNode?: CascadingFilterNode | null;
    lineData?: { f: number; value: number }[];
    enableCutoff?: boolean;
    enableResonance?: boolean;
    enableSlope?: boolean;
    showBands?: boolean;
    bandRegions?: BandRegion[];
    sequencer?: Sequencer | null;
    enableMidiFollow?: boolean;
    midiFollow?: boolean;
  } = $props();

  // — UI state —
  let cutoffFreq = $state(500);
  let cutoffOffsetOctaves = $state(0);
  let qValue = $state(1);
  let filtSelect = $state<FilterType>("lowpass");
  let slopeSelect = $state(1); // 1 = 12dB, 2 = 24dB, 4 = 48dB
  let scheduleVersion = $state(0);

  const MIN_CUTOFF = 20;
  const MIDI_FOLLOW_REF = 60;
  const MIDI_FOLLOW_REF_HZ = midiToHz(MIDI_FOLLOW_REF);
  const MIDI_FOLLOW_OFFSET_OCTAVES = 4;

  const effectiveBaseCutoff = $derived(
    midiFollow
      ? MIDI_FOLLOW_REF_HZ * Math.pow(2, cutoffOffsetOctaves)
      : cutoffFreq
  );

  const audio = useAudioNode(
    (ctx) => new CascadingFilterNode("filterDemo", ctx, slopeSelect),
    {
      inputNode: () => inputNode,
      outputNode: () => outputNode,
    }
  );

  $effect(() => {
    filterNode = audio.current;
  });

  $effect(() => {
    const filter = audio.current;
    const seq = sequencer;
    if (!filter) return;
    filter.setSequencer(seq);
    const unsubscribe = seq?.subscribe(() => {
      scheduleVersion += 1;
    });
    return () => {
      unsubscribe?.();
      filter.setSequencer(null);
    };
  });

  // — Sync filter params and response whenever UI state changes —
  $effect(() => {
    const filter = audio.current;
    if (!filter) {
      bandRegions = showBands
        ? FilterResponseAnalyzer.getBandRegions(filtSelect, effectiveBaseCutoff, qValue, slopeSelect)
        : [];
      return;
    }
    filter.setParams({
      cutoff: effectiveBaseCutoff,
      q: qValue,
      type: filtSelect,
      slope: slopeSelect,
      midiFollow,
      midiFollowRef: MIDI_FOLLOW_REF,
    });
    lineData = filter.getLineData();
    bandRegions = showBands
      ? FilterResponseAnalyzer.getBandRegions(filtSelect, filter.getEffectiveCutoff(), qValue, slopeSelect)
      : [];
  });

  // — Live RAF response updater while tracking sequenced MIDI notes —
  $effect(() => {
    void scheduleVersion;
    void midiFollow;
    void sequencer;
    const filter = audio.current;
    if (!filter || !filter.isFollowingSequence()) return;

    let rafId = 0;
    let lastCutoff = -1;
    const tick = () => {
      const following = filter.isFollowingSequence();
      const currentCutoff = filter.getEffectiveCutoff();
      if (Math.abs(currentCutoff - lastCutoff) > 0.25) {
        lastCutoff = currentCutoff;
        lineData = filter.getLineData();
        if (showBands) {
          bandRegions = FilterResponseAnalyzer.getBandRegions(filtSelect, currentCutoff, qValue, slopeSelect);
        }
      }
      if (following) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  });
</script>

<div class="flex flex-col gap-6 p-4">
  <div class="flex flex-col md:flex-row gap-8 items-center justify-center p-4 bg-base-200/50 rounded-xl">
    <Radio
      label="Filter Type"
      options={[
        { label: "Lowpass",  value: "lowpass"  satisfies FilterType },
        { label: "Highpass", value: "highpass" satisfies FilterType },
        { label: "Bandpass", value: "bandpass" satisfies FilterType },
      ]}
      bind:value={filtSelect}
    />

    {#if enableSlope}
      <Radio
        label="Slope"
        options={[
          { label: "12dB/oct", value: 1 },
          { label: "24dB/oct", value: 2 },
          { label: "48dB/oct", value: 4 },
        ]}
        bind:value={slopeSelect}
      />
    {/if}

    {#if enableMidiFollow}
      <Toggle bind:checked={midiFollow} colored={true} verticalLayout={true}>
        <span class="text-sm font-medium">MIDI Follow</span>
      </Toggle>
    {/if}

    <!-- TODO: change to an h-slider that corresponds to the spectrograph -->
    <div class="flex flex-row gap-4 items-center">
      {#if enableCutoff}
        {#if midiFollow}
          <Knob
            bind:value={cutoffOffsetOctaves}
            min={-MIDI_FOLLOW_OFFSET_OCTAVES}
            max={MIDI_FOLLOW_OFFSET_OCTAVES}
            step={0.01}
            label="TODO"
            unit="oct"
            scale="linear"
            defaultValue={0}
            size={80}
          />
        {:else}
          <Knob
            bind:value={cutoffFreq}
            min={MIN_CUTOFF}
            max={20000}
            step={1}
            label="Cutoff"
            unit="Hz"
            scale="log"
            defaultValue={500}
            size={80}
          />
        {/if}
      {/if}
      {#if enableResonance}
        <Knob
          bind:value={qValue}
          min={0.1}
          max={20}
          step={0.1}
          label="Resonance (Q)"
          defaultValue={1}
          size={80}
        />
      {/if}
    </div>
  </div>
</div>
