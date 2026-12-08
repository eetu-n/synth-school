import type { OscWaveform } from "$lib/audio/nodes/OscNode";

export type SynthParams = {
    waveform: OscWaveform;
    /** Hz (`20..10000`). */
    frequency: number;
    /** Hz (`20..20000`). */
    cutoff: number;
    /** Linear Q (`0.1..10`), converted to dB in `SubtractiveVoice`. */
    resonance: number;
    /** Normalized amplitude (`0..1`). */
    gain: number;
    /** ms (`0..5000`). */
    attack: number;
    /** ms (`0..5000`). */
    decay: number;
    /** Normalized level (`0..1`). */
    sustain: number;
    /** ms (`0..5000`). */
    release: number;
};

export const DEFAULT_SYNTH_PARAMS: SynthParams = {
    waveform: "sawtooth",
    frequency: 440,
    cutoff: 2000,
    resonance: 0.1,
    gain: 0.5,
    attack: 10,
    decay: 100,
    sustain: 0.7,
    release: 100
};
