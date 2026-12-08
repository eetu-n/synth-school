import { getContext, setContext } from "svelte";
import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";

export type AudioOutputGetter = () => RoutedAudioNode | null | undefined;

const AUDIO_OUTPUT_CONTEXT_KEY = Symbol("audio-output");

/**
 * Registers a reactive default output node getter for descendant audio components.
 *
 * @param getOutput - Getter returning the destination node for child nodes when no explicit `outputNode` is provided.
 */
export function setAudioOutput(getOutput: AudioOutputGetter): void {
    setContext(AUDIO_OUTPUT_CONTEXT_KEY, getOutput);
}

/**
 * Returns the nearest ancestor audio output getter, or `undefined` outside a routed component tree.
 */
export function getAudioOutput(): AudioOutputGetter | undefined {
    try {
        return getContext<AudioOutputGetter | undefined>(AUDIO_OUTPUT_CONTEXT_KEY);
    } catch {
        return undefined;
    }
}
