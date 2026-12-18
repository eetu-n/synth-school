import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
import { getAudioOutput } from "$lib/audio/framework/audioOutputContext";
import { useContextNode } from "$lib/audio/framework/useContextNode.svelte";

export type AudioNodeTarget = RoutedAudioNode | null | undefined;
export type AudioNodeTargets = AudioNodeTarget | readonly AudioNodeTarget[];

export interface UseAudioNodeOptions {
    inputNode?: () => RoutedAudioNode | null | undefined;
    outputNode?: () => AudioNodeTargets;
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
    outputNodeOrOptions?: (() => AudioNodeTargets) | UseAudioNodeOptions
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
        const resolvedOutputs = $derived.by(() => {
            const explicitOutput = getOutput ? getOutput() : undefined;
            const raw = explicitOutput !== undefined ? explicitOutput : contextOutput?.();
            if (!raw) return [];
            const list = Array.isArray(raw) ? raw : [raw];
            return list.filter((n): n is RoutedAudioNode => n != null);
        });

        let activeNode: RoutedAudioNode | null = null;
        const connected = new Set<RoutedAudioNode>();

        $effect(() => {
            const currentNode = nodeRef.current;
            const nextTargets = new Set(resolvedOutputs);

            if (activeNode !== currentNode) {
                if (activeNode) {
                    for (const target of connected) {
                        activeNode.disconnect(target);
                    }
                }
                connected.clear();
                activeNode = currentNode;
            }

            if (!currentNode) return;

            for (const target of connected) {
                if (!nextTargets.has(target)) {
                    currentNode.disconnect(target);
                    connected.delete(target);
                }
            }
            for (const target of nextTargets) {
                if (!connected.has(target)) {
                    currentNode.connect(target);
                    connected.add(target);
                }
            }
        });

        $effect(() => {
            return () => {
                if (activeNode) {
                    for (const target of connected) {
                        activeNode.disconnect(target);
                    }
                }
                connected.clear();
                activeNode = null;
            };
        });
    }

    return nodeRef;
}
