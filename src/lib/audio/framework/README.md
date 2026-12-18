# Audio Framework (`src/lib/audio/framework`)

Web Audio and Faust WebAssembly runtime infrastructure and graph topology management.

## Structure

- **Context & State**: `audioContextManager.ts` manages context lifecycle, browser autoplay unlocking, and master-bus (`preMasterNode` → `masterNode` → `destinationNode`) setup/teardown; `audioState.svelte.ts` tracks active graph nodes, master gain/mute, start state, and DSP loading state; `midiState.svelte.ts` manages shared Web MIDI device enumeration and channel message dispatch.
- **Routing & Parameters**: `RoutedAudioNode.ts` tracks audio-signal graph topology; `AutomationNode.ts` routes control/modulation signals to `AudioParam` targets (and indexes active sources per param); `RouterNode.ts` acts as a pass-through junction for fan-in/fan-out routing; `audioParam.ts` provides smoothed parameter updates.
- **Lifecycle Hooks & Faust**: `useContextNode.svelte.ts` provides shared `AudioContext`-scoped creation/disposal; `audioOutputContext.ts` provides Svelte context default output routing used by `useAudioNode.svelte.ts`; `useAudioNode.svelte.ts` and `useAutomationNode.svelte.ts` manage node lifecycles and single or multi-target fan-out connections (with `Set`-diffed connect/disconnect and explicit `[]` opting out of `audioOutputContext` fallback); `useSilentSink.svelte.ts` mounts muted analyzer sinks; `FaustNode.ts` wraps Faust WebAssembly worklets with `useFaustNode.svelte.ts` delegating lifecycle to `useAudioNode`; `useAudioAnalyser.svelte.ts` manages visualizers.

## Architecture Flow

```
[ Synth / Oscillator Component ]
            │ (useAudioNode / useFaustNode)
            ▼
   [ RoutedAudioNode / FaustNode ]
            │
            ▼
     [ preMasterNode ] (RouterNode)
            │
            ▼
      [ masterNode ] (RoutedAudioNode<GainNode>)
            │
            ▼
    [ destinationNode ] (AudioDestinationNode)
            │
            ▼
       [ Speakers ]
```
