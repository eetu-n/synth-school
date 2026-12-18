# Audio Nodes (`src/lib/audio/nodes`)

Native Web Audio building-block nodes and filter analysis utilities:

- `OscNode.ts`: Persistent `OscillatorNode` wrapper supporting built-in waveforms, `PeriodicWave`, smoothed live updates, and timeline scheduling.
- `SuperSawNode.ts`: Multi-voice detuned sawtooth wrapper (`0..100` voices) with randomized detune spread and shared pitch/FM modulation.
- `VcaNode.ts`: `GainNode` wrapper exposing a modulatable `gain` `AudioParam`.
- `EnvelopeNode.ts`: `ConstantSourceNode`-backed ADSR control signal generator (`AutomationNode`) with JS-tracked segment evaluation for click-free retriggering.
- `ConstantCvNode.ts`: Constant-voltage `ConstantSourceNode` (`AutomationNode`) for MIDI pitch (`V/Oct`) and velocity control signals.
- `LfoNode.ts`: Low-frequency modulator (`AutomationNode`) mapping an `OscillatorNode` to a `[min, max]` control signal interval.
- `NoiseNode.ts`: Looping white-noise buffer generator with continuous smoothed gain control and output gating.
- `CvGainNode.ts`: `GainNode`-backed `AutomationNode` for scaling or summing `AutomationNode` and `RoutedAudioNode` control signals into `AudioParam` targets.
- `periodicWaves.ts`: Fourier-series `PeriodicWave` builder for additive synthesis demos.
- `CascadingFilterNode.ts`: Multi-stage filter chaining native biquads to support `0` (bypass) or variable slopes (12/24/48 dB/oct), with optional `Sequencer` MIDI-follow key tracking.
- `FilterResponseAnalyzer.ts`: Response curve and band boundary calculation (passband, transition band, stopband).
