import { untrack } from "svelte";
import { getAudioContext } from "$lib/audio/framework/audioContextManager";
import { audioState } from "$lib/audio/framework/audioState.svelte";

export interface DestroyableNode {
    destroy(): void;
}

export interface UseContextNodeOptions {
    enabled?: () => boolean;
}

/**
 * Reactive Svelte hook that creates a context-scoped node when an `AudioContext` is running
 * and tears it down when disabled, stopped, or unmounted.
 *
 * @param factory - Creates (synchronously or asynchronously) the node for the active `AudioContext`.
 * @param options - Optional lifecycle configuration.
 * @returns Reactive getter for the created node, or `null` while inactive, disabled, or loading.
 */
export function useContextNode<T extends DestroyableNode>(
    factory: (context: AudioContext) => T | null | Promise<T | null>,
    options?: UseContextNodeOptions
) {
    let node = $state<T | null>(null);
    const isEnabled = $derived(options?.enabled ? options.enabled() : true);

    $effect(() => {
        const activeContext = audioState.context;
        if (!activeContext || !isEnabled) {
            node = null;
            return;
        }

        let activeNode: T | null = null;
        let isDestroyed = false;

        async function init() {
            const context = await getAudioContext();
            if (isDestroyed || context !== activeContext) return;

            const created = await untrack(() => factory(context));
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

    return {
        get current(): T | null {
            return node;
        }
    };
}
