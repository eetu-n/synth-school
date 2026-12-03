import FaustNode from "$lib/audio/framework/FaustNode";
import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
import { useAudioNode, type UseAudioNodeOptions } from "$lib/audio/framework/useAudioNode.svelte";

export type UseFaustNodeOptions = UseAudioNodeOptions;

/**
 * Reactive Svelte hook that loads a Faust DSP node and connects it to an optional output node.
 *
 * @param dspName - Name of the compiled Faust DSP module to load.
 * @param outputNodeOrOptions - Output node getter or options object.
 * @returns Reactive getter for the created `FaustNode`, or `null` while loading.
 */
export function useFaustNode(
    dspName: string,
    outputNodeOrOptions?: (() => RoutedAudioNode<any> | null | undefined) | UseFaustNodeOptions
) {
    const audio = useAudioNode(
        (context) => FaustNode.create(dspName, context),
        outputNodeOrOptions
    );

    return {
        get current() {
            return audio.current;
        },
        setParam(param: string, value: number | boolean) {
            audio.current?.setParamValue(param, typeof value === "boolean" ? (value ? 1 : 0) : value);
        }
    };
}
