import RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
import { setSmoothParam } from "$lib/audio/framework/audioParam";
import { FilterResponseAnalyzer } from "$lib/audio/nodes/FilterResponseAnalyzer";
import type Sequencer from "$lib/audio/sequencer";

const DEFAULT_MIDI_FOLLOW_REF = 60;
const DETUNE_RESET_DELAY_SEC = 0.15;
const DETUNE_RESET_TAU_SEC = 0.03;
const DETUNE_SETTLE_SEC = 0.25;

export interface FilterParams {
  cutoff?: number;
  q?: number;
  type?: number | BiquadFilterType;
  slope?: number;
  smooth?: boolean;
  midiFollow?: boolean | number;
  midiFollowRef?: number;
}

/**
 * Multi-stage biquad filter node supporting selectable `0` (bypass) or 12, 24, and 48 dB/oct slopes,
 * with optional `Sequencer` MIDI-follow key tracking.
 */
export default class CascadingFilterNode extends RoutedAudioNode<AudioNode> {
  public filterNodes: BiquadFilterNode[];
  private analyzerFilter: BiquadFilterNode;
  private inputGain: GainNode;

  private cutoffFreq: number = 500;
  private qValue: number = 1;
  private filtSelect: number = 0; // 0 = LP, 1 = HP, 2 = BP
  private slopeSelect: number = 1; // 0 = bypass, 1 = 12dB, 2 = 24dB, 4 = 48dB
  private filterAnalyzer: FilterResponseAnalyzer;
  private sequencer: Sequencer | null = null;
  private unsubscribeSequencer: (() => void) | null = null;
  private midiFollowAmount: number = 0;
  private midiFollowRef: number = DEFAULT_MIDI_FOLLOW_REF;

  constructor(name: string, context: AudioContext, initialSlope = 1) {
    super(name, context, null);

    this.inputGain = context.createGain();
    this.filterNodes = [
      context.createBiquadFilter(),
      context.createBiquadFilter(),
      context.createBiquadFilter(),
      context.createBiquadFilter()
    ];
    this.analyzerFilter = context.createBiquadFilter();

    // Chain the input buffer and 4 biquads in series internally
    this.inputGain.connect(this.filterNodes[0]);
    for (let i = 0; i < 3; i++) {
      this.filterNodes[i].connect(this.filterNodes[i + 1]);
    }

    this.slopeSelect = Math.max(0, Math.floor(initialSlope));
    this.audioNode = this.activeOutput;
    this.filterAnalyzer = new FilterResponseAnalyzer();

    this.updateParams();
  }

  get activeFilter(): BiquadFilterNode {
    const idx = Math.min(this.slopeSelect - 1, this.filterNodes.length - 1);
    return this.filterNodes[Math.max(0, idx)];
  }

  get activeOutput(): AudioNode {
    return this.slopeSelect <= 0 ? this.inputGain : this.activeFilter;
  }

  get frequencyParams(): AudioParam[] {
    return this.filterNodes.map(fn => fn.frequency);
  }

  get qParams(): AudioParam[] {
    return this.filterNodes.map(fn => fn.Q);
  }

  get detuneParams(): AudioParam[] {
    return this.filterNodes.map(fn => fn.detune);
  }

  setSequencer(sequencer: Sequencer | null): void {
    if (this.sequencer === sequencer) return;
    this.unsubscribeSequencer?.();
    this.unsubscribeSequencer = null;
    this.sequencer = sequencer;
    if (sequencer) {
      this.unsubscribeSequencer = sequencer.subscribe(() => this.applyMidiFollowSchedule());
    }
    this.applyMidiFollowSchedule();
  }

  override connectFrom(inputNode: RoutedAudioNode): boolean {
    if (!inputNode.audioNode) {
      console.error(
        "Attempting to connect input node " + inputNode.name + " to output node " + this.name + ", but input has no audioNode"
      );
      return false;
    }
    inputNode.audioNode.connect(this.inputGain);
    if (import.meta.env.DEV) {
      console.log(`Connected ${inputNode.name} to ${this.name}`);
    }
    return true;
  }

  override disconnectFrom(inputNode: RoutedAudioNode): void {
    if (inputNode.audioNode) {
      try {
        inputNode.audioNode.disconnect(this.inputGain);
      } catch (e) {
        // Ignore DOMException if already disconnected
      }
    }
  }

  setParams(params: FilterParams) {
    if (params.slope !== undefined) {
      const nextSlope = Math.max(0, Math.floor(params.slope));
      if (nextSlope !== this.slopeSelect) {
        const outputs = [...this.getOutputs()];
        // Disconnect current outputs from the old active node
        outputs.forEach(output => {
          output.disconnectFrom(this);
        });

        this.slopeSelect = nextSlope;
        this.audioNode = this.activeOutput;

        // Reconnect outputs to the new active node
        outputs.forEach(output => {
          output.connectFrom(this);
        });
      }
    }

    if (params.cutoff !== undefined) this.cutoffFreq = params.cutoff;
    if (params.q !== undefined) this.qValue = params.q;
    if (params.type !== undefined) {
      if (typeof params.type === "number") {
        this.filtSelect = params.type;
      } else {
        if (params.type === "lowpass") this.filtSelect = 0;
        else if (params.type === "highpass") this.filtSelect = 1;
        else if (params.type === "bandpass") this.filtSelect = 2;
      }
    }

    let followChanged = false;
    if (params.midiFollow !== undefined) {
      const nextAmount =
        typeof params.midiFollow === "number"
          ? Math.max(0, Math.min(1, params.midiFollow))
          : params.midiFollow
            ? 1
            : 0;
      if (nextAmount !== this.midiFollowAmount) {
        this.midiFollowAmount = nextAmount;
        followChanged = true;
      }
    }
    if (params.midiFollowRef !== undefined && params.midiFollowRef !== this.midiFollowRef) {
      this.midiFollowRef = params.midiFollowRef;
      followChanged = true;
    }

    this.updateParams(params.smooth);
    if (followChanged) {
      this.applyMidiFollowSchedule();
    }
  }

  private getFilterTypeStr(): BiquadFilterType {
    return this.filtSelect === 0 ? "lowpass" : this.filtSelect === 1 ? "highpass" : "bandpass";
  }

  private updateParams(smooth = false) {
    const typeStr = this.getFilterTypeStr();
    const stageDivisor = Math.max(1, this.slopeSelect);

    this.filterNodes.forEach(fn => {
      setSmoothParam(fn.frequency, this.cutoffFreq, this.context, smooth);
      setSmoothParam(fn.Q, this.qValue / stageDivisor, this.context, smooth);
      fn.type = typeStr;
    });
  }

  private noteToDetuneCents(midi: number): number {
    return this.midiFollowAmount * (midi - this.midiFollowRef) * 100;
  }

  private applyMidiFollowSchedule(): void {
    const now = this.context.currentTime;
    const notes =
      this.midiFollowAmount > 0 && this.sequencer ? this.sequencer.getScheduledNotes() : [];
    const resetTime =
      notes.length > 0 ? notes[notes.length - 1].endTime + DETUNE_RESET_DELAY_SEC : 0;

    if (notes.length === 0 || now >= resetTime) {
      this.filterNodes.forEach(fn => {
        setSmoothParam(fn.detune, 0, this.context, true);
      });
      return;
    }

    const currentNote = this.sequencer?.getNoteAt(now) ?? null;
    const currentCents = currentNote ? this.noteToDetuneCents(currentNote.midi) : 0;

    this.filterNodes.forEach(fn => {
      fn.detune.cancelScheduledValues(now);
      fn.detune.setValueAtTime(currentCents, now);
      for (const note of notes) {
        if (note.startTime > now) {
          fn.detune.setValueAtTime(this.noteToDetuneCents(note.midi), note.startTime);
        }
      }
      fn.detune.setTargetAtTime(0, resetTime, DETUNE_RESET_TAU_SEC);
    });
  }

  getCurrentDetuneCents(atTime = this.context.currentTime): number {
    if (this.midiFollowAmount <= 0 || !this.sequencer) return 0;
    const notes = this.sequencer.getScheduledNotes();
    if (notes.length === 0) return 0;

    const resetTime = notes[notes.length - 1].endTime + DETUNE_RESET_DELAY_SEC;
    if (atTime < resetTime) {
      const active = this.sequencer.getNoteAt(atTime);
      return active ? this.noteToDetuneCents(active.midi) : 0;
    }

    if (atTime >= resetTime + DETUNE_SETTLE_SEC) {
      return 0;
    }

    const lastCents = this.noteToDetuneCents(notes[notes.length - 1].midi);
    return lastCents * Math.exp(-(atTime - resetTime) / DETUNE_RESET_TAU_SEC);
  }

  getEffectiveCutoff(atTime = this.context.currentTime): number {
    const cents = this.getCurrentDetuneCents(atTime);
    const maxFreq = Math.min(20000, this.context.sampleRate * 0.49);
    return Math.max(10, Math.min(maxFreq, this.cutoffFreq * Math.pow(2, cents / 1200)));
  }

  isFollowingSequence(atTime = this.context.currentTime): boolean {
    if (this.midiFollowAmount <= 0 || !this.sequencer) return false;
    const notes = this.sequencer.getScheduledNotes();
    if (notes.length === 0) return false;
    const endTime = notes[notes.length - 1].endTime + DETUNE_RESET_DELAY_SEC + DETUNE_SETTLE_SEC;
    return atTime < endTime;
  }

  getLineData(numPoints: number = 1000, fMin: number = 20, fMax: number = 20000) {
    const stageDivisor = Math.max(1, this.slopeSelect);
    this.analyzerFilter.type = this.getFilterTypeStr();
    this.analyzerFilter.Q.value = this.qValue / stageDivisor;
    this.analyzerFilter.frequency.value = this.getEffectiveCutoff();

    return this.filterAnalyzer.getResponseLineData(
      this.analyzerFilter,
      numPoints,
      fMin,
      fMax,
      this.slopeSelect
    );
  }

  override destroy() {
    this.unsubscribeSequencer?.();
    this.unsubscribeSequencer = null;
    this.sequencer = null;
    try {
      this.inputGain.disconnect(this.filterNodes[0]);
    } catch (e) {}
    for (let i = 0; i < 3; i++) {
      try {
        this.filterNodes[i].disconnect(this.filterNodes[i + 1]);
      } catch (e) {}
    }
    super.destroy();
  }
}
