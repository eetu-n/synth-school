import { untrack } from "svelte";
import AutomationNode from "$lib/audio/framework/AutomationNode";
import { useContextNode } from "$lib/audio/framework/useContextNode.svelte";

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
export function getAutomationSources(param: AudioParam | null | undefined): AutomationNode[] {
    void automationVersion;
    return param ? AutomationNode.getSources(param) : [];
}

export interface UseAutomationNodeOptions {
    targetParam?: () => AudioParam | null | undefined;
    enabled?: () => boolean;
}

/**
 * Reactive Svelte hook that creates an `AutomationNode` when an `AudioContext` is running
 * and manages its target `AudioParam` connection and disposal.
 *
 * @param factory - Creates (synchronously or asynchronously) the automation node for the active `AudioContext`.
 * @param targetParamOrOptions - Target `AudioParam` getter or options object.
 * @returns Reactive getter for the created automation node, or `null` while inactive or loading.
 */
export function useAutomationNode<T extends AutomationNode>(
    factory: (context: AudioContext) => T | null | Promise<T | null>,
    targetParamOrOptions?: (() => AudioParam | null | undefined) | UseAutomationNodeOptions
) {
    const options =
        typeof targetParamOrOptions === "function"
            ? { targetParam: targetParamOrOptions }
            : targetParamOrOptions;

    const getTarget = options?.targetParam;

    const nodeRef = useContextNode(factory, { enabled: options?.enabled });

    if (getTarget) {
        const resolvedTarget = $derived(getTarget());

        $effect(() => {
            const currentTarget = resolvedTarget;
            const currentNode = nodeRef.current;
            if (currentNode && currentTarget) {
                currentNode.connect(currentTarget);
                return () => currentNode.disconnect(currentTarget);
            }
        });
    }

    return nodeRef;
}
