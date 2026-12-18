import { getContext, setContext } from "svelte";
import type RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
import type { ParamValue } from "$lib/modular/types";

export interface PatchContext {
    getAudioNode: (id: string) => RoutedAudioNode | null;
    getGate: (id: string) => boolean;
    setGate: (id: string, active: boolean) => void;
    getMidiNote: (id: string) => number | null;
    updateParam: (id: string, key: string, value: ParamValue) => void;
    deleteNode: (id: string) => void;
}

const PATCH_CONTEXT_KEY = Symbol("patch-context");

/**
 * Registers the active modular patch context for descendant module node components.
 */
export function setPatchContext(context: PatchContext): void {
    setContext(PATCH_CONTEXT_KEY, context);
}

/**
 * Retrieves the active modular patch context provided by `ModularSynth`.
 */
export function getPatchContext(): PatchContext {
    const ctx = getContext<PatchContext | undefined>(PATCH_CONTEXT_KEY);
    if (!ctx) {
        throw new Error("PatchContext not found");
    }
    return ctx;
}
