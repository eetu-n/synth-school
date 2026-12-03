import { untrack } from "svelte";
import AutomationNode from "$lib/audio/framework/AutomationNode";
import { getAudioContext } from "$lib/audio/framework/audioContextManager";
import { audioState } from "$lib/audio/framework/audioState.svelte";

let nextVersion = 0;
let automationVersion = $state(0);
AutomationNode.subscribe(() => {
    untrack(() => {
        automationVersion = ++nextVersion;
    });
});

/**
 * Reactively returns all `AutomationNode`s currently connected to `param`.
 */
export function getAutomationSources(param: AudioParam | null | undefined): AutomationNode<any>[] {
    void automationVersion;
    return param ? AutomationNode.getSources(param) : [];
}

export interface UseAutomationNodeOptions {
    targetParam?: () => AudioParam | null | undefined;
}

/**
 * Reactive Svelte hook that creates an `AutomationNode` when an `AudioContext` is running
 * and manages its target `AudioParam` connection and disposal.
 *
 * @param factory - Creates (synchronously or asynchronously) the automation node for the active `AudioContext`.
 * @param targetParamOrOptions - Target `AudioParam` getter or options object.
 * @returns Reactive getter for the created automation node, or `null` while inactive or loading.
 */
export function useAutomationNode<T extends AutomationNode<any>>(
    factory: (context: AudioContext) => T | null | Promise<T | null>,
    targetParamOrOptions?: (() => AudioParam | null | undefined) | UseAutomationNodeOptions
) {
    let node = $state<T | null>(null);

    const getTarget =
        typeof targetParamOrOptions === "function"
            ? targetParamOrOptions
            : targetParamOrOptions?.targetParam;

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

    if (getTarget) {
        $effect(() => {
            const currentTarget = getTarget();
            const currentNode = node;
            if (currentNode && currentTarget) {
                currentNode.connect(currentTarget);
                return () => currentNode.disconnect(currentTarget);
            }
        });
    }

    return {
        get current(): T | null {
            return node;
        }
    };
}
