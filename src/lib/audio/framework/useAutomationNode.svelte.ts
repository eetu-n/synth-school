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

export type AudioParamTarget = AudioParam | null | undefined;
export type AudioParamTargets = AudioParamTarget | readonly AudioParamTarget[];

export interface UseAutomationNodeOptions {
    targetParam?: () => AudioParamTargets;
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
    targetParamOrOptions?: (() => AudioParamTargets) | UseAutomationNodeOptions
) {
    const options =
        typeof targetParamOrOptions === "function"
            ? { targetParam: targetParamOrOptions }
            : targetParamOrOptions;

    const getTarget = options?.targetParam;

    const nodeRef = useContextNode(factory, { enabled: options?.enabled });

    if (getTarget) {
        const resolvedTargets = $derived.by(() => {
            const raw = getTarget();
            if (!raw) return [];
            const list = Array.isArray(raw) ? raw : [raw];
            return list.filter((p): p is AudioParam => p != null);
        });

        let activeNode: AutomationNode | null = null;
        const connected = new Set<AudioParam>();

        $effect(() => {
            const currentNode = nodeRef.current;
            const nextTargets = new Set(resolvedTargets);

            if (activeNode !== currentNode) {
                if (activeNode) {
                    for (const param of connected) {
                        activeNode.disconnect(param);
                    }
                }
                connected.clear();
                activeNode = currentNode;
            }

            if (!currentNode) return;

            for (const param of connected) {
                if (!nextTargets.has(param)) {
                    currentNode.disconnect(param);
                    connected.delete(param);
                }
            }
            for (const param of nextTargets) {
                if (!connected.has(param)) {
                    currentNode.connect(param);
                    connected.add(param);
                }
            }
        });

        $effect(() => {
            return () => {
                if (activeNode) {
                    for (const param of connected) {
                        activeNode.disconnect(param);
                    }
                }
                connected.clear();
                activeNode = null;
            };
        });
    }

    return nodeRef;
}
