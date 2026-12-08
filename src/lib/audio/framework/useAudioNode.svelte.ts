import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
import { getAudioOutput } from "$lib/audio/framework/audioOutputContext";
import { useContextNode } from "$lib/audio/framework/useContextNode.svelte";

export interface UseAudioNodeOptions {
    inputNode?: () => RoutedAudioNode | null | undefined;
    outputNode?: () => RoutedAudioNode | null | undefined;
    enabled?: () => boolean;
}

/**
 * Reactive Svelte hook that creates a `RoutedAudioNode` when an `AudioContext` is running
 * and manages its input/output connections and disposal.
 *
 * @param factory - Creates (synchronously or asynchronously) the node for the active `AudioContext`.
 * @param outputNodeOrOptions - Output node getter or connection options.
 * @returns Reactive getter for the created node, or `null` while inactive or loading.
 */
export function useAudioNode<T extends RoutedAudioNode>(
    factory: (context: AudioContext) => T | null | Promise<T | null>,
    outputNodeOrOptions?: (() => RoutedAudioNode | null | undefined) | UseAudioNodeOptions
) {
    const options =
        typeof outputNodeOrOptions === "function"
            ? { outputNode: outputNodeOrOptions }
            : outputNodeOrOptions;

    const getInput = options?.inputNode;
    const getOutput = options?.outputNode;
    const contextOutput = getAudioOutput();

    const nodeRef = useContextNode(factory, { enabled: options?.enabled });

    if (getInput) {
        const resolvedInput = $derived(getInput());

        $effect(() => {
            const currentInput = resolvedInput;
            const currentNode = nodeRef.current;
            if (currentNode && currentInput) {
                currentInput.connect(currentNode);
                return () => currentInput.disconnect(currentNode);
            }
        });
    }

    if (getOutput || contextOutput) {
        const resolvedOutput = $derived.by(() => {
            const explicitOutput = getOutput ? getOutput() : undefined;
            return explicitOutput !== undefined ? explicitOutput : contextOutput?.();
        });

        $effect(() => {
            const currentOutput = resolvedOutput;
            const currentNode = nodeRef.current;
            if (currentNode && currentOutput) {
                currentNode.connect(currentOutput);
                return () => currentNode.disconnect(currentOutput);
            }
        });
    }

    return nodeRef;
}
