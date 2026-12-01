import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
import { getAudioContext } from "$lib/audio/framework/audioContextManager";
import { audioState } from "$lib/audio/framework/audioState.svelte";

export interface UseAudioNodeOptions {
    inputNode?: () => RoutedAudioNode<any> | null | undefined;
    outputNode?: () => RoutedAudioNode<any> | null | undefined;
}

/**
 * Reactive Svelte hook that creates a `RoutedAudioNode` when an `AudioContext` is running
 * and manages its input/output connections and disposal.
 *
 * @param factory - Creates (synchronously or asynchronously) the node for the active `AudioContext`.
 * @param outputNodeOrOptions - Output node getter or connection options.
 * @returns Reactive getter for the created node, or `null` while inactive or loading.
 */
export function useAudioNode<T extends RoutedAudioNode<any>>(
    factory: (context: AudioContext) => T | null | Promise<T | null>,
    outputNodeOrOptions?: (() => RoutedAudioNode<any> | null | undefined) | UseAudioNodeOptions
) {
    let node = $state<T | null>(null);

    const getInput =
        typeof outputNodeOrOptions === "function"
            ? undefined
            : outputNodeOrOptions?.inputNode;

    const getOutput =
        typeof outputNodeOrOptions === "function"
            ? outputNodeOrOptions
            : outputNodeOrOptions?.outputNode;

    $effect(() => {
        const activeContext = audioState.context;
        if (!activeContext) {
            node = null;
            return;
        }

        let activeNode: T | null = null;
        let isDestroyed = false;

        async function init() {
            const context = await getAudioContext();
            if (isDestroyed || context !== activeContext) return;

            const created = await factory(context);
            if (isDestroyed || context !== activeContext) {
                created?.destroy();
                return;
            }
            node = created;
            activeNode = created;
        }

        init();

        return () => {
            isDestroyed = true;
            activeNode?.destroy();
            node = null;
        };
    });

    if (getInput) {
        $effect(() => {
            const currentInput = getInput();
            const currentNode = node;
            if (currentNode && currentInput) {
                currentInput.connect(currentNode);
                return () => currentInput.disconnect(currentNode);
            }
        });
    }

    if (getOutput) {
        $effect(() => {
            const currentOutput = getOutput();
            const currentNode = node;
            if (currentNode && currentOutput) {
                currentNode.connect(currentOutput);
                return () => currentNode.disconnect(currentOutput);
            }
        });
    }

    return {
        get current(): T | null {
            return node;
        }
    };
}
