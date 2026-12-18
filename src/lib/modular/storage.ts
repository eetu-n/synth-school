import { browser } from "$app/environment";
import { canConnect } from "./graph";
import { MODULES, resolveNodeParams } from "./modules";
import type { ModuleType, PatchEdgeSpec, PatchNodeSpec, SynthPatch } from "./types";

export const DEFAULT_PATCH_STORAGE_KEY = "synth-school:modular-patch";

/**
 * Validates and normalizes an untrusted JSON value into a safe `SynthPatch`, or returns `null`.
 */
export function sanitizePatch(raw: unknown): SynthPatch | null {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;

    const candidate = raw as { v?: unknown; nodes?: unknown; edges?: unknown };
    if (candidate.v !== 1 || !Array.isArray(candidate.nodes) || !Array.isArray(candidate.edges)) {
        return null;
    }

    const seenIds = new Set<string>();
    const nodes: PatchNodeSpec[] = [];

    for (const entry of candidate.nodes) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
        const rawNode = entry as {
            id?: unknown;
            type?: unknown;
            params?: unknown;
            pos?: unknown;
        };
        if (typeof rawNode.id !== "string" || !rawNode.id) continue;
        if (seenIds.has(rawNode.id)) continue;
        if (typeof rawNode.type !== "string" || !Object.hasOwn(MODULES, rawNode.type)) continue;

        const type = rawNode.type as ModuleType;
        const rawParams =
            rawNode.params && typeof rawNode.params === "object" && !Array.isArray(rawNode.params)
                ? (rawNode.params as Readonly<Record<string, unknown>>)
                : undefined;

        const cleanNode: PatchNodeSpec = {
            id: rawNode.id,
            type,
            params: resolveNodeParams(type, rawParams)
        };

        if (
            Array.isArray(rawNode.pos) &&
            rawNode.pos.length === 2 &&
            typeof rawNode.pos[0] === "number" &&
            typeof rawNode.pos[1] === "number" &&
            Number.isFinite(rawNode.pos[0]) &&
            Number.isFinite(rawNode.pos[1])
        ) {
            cleanNode.pos = [Math.round(rawNode.pos[0]), Math.round(rawNode.pos[1])];
        }

        seenIds.add(cleanNode.id);
        nodes.push(cleanNode);
    }

    const cleanPatch: SynthPatch = {
        v: 1,
        nodes,
        edges: []
    };

    for (const entry of candidate.edges) {
        if (!Array.isArray(entry) || entry.length !== 2) continue;
        const [sourceRef, targetRef] = entry;
        if (typeof sourceRef !== "string" || typeof targetRef !== "string") continue;
        if (!canConnect(cleanPatch, sourceRef, targetRef)) continue;
        const edge: PatchEdgeSpec = [sourceRef, targetRef];
        cleanPatch.edges.push(edge);
    }

    return cleanPatch;
}

/**
 * Loads and sanitizes the saved `SynthPatch` from `localStorage`, or returns `null`.
 */
export function loadStoredPatch(storageKey = DEFAULT_PATCH_STORAGE_KEY): SynthPatch | null {
    if (!browser || !storageKey) return null;
    try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) return null;
        return sanitizePatch(JSON.parse(raw));
    } catch {
        return null;
    }
}

/**
 * Persists `patch` to `localStorage` under `storageKey`.
 */
export function saveStoredPatch(
    patch: SynthPatch,
    storageKey = DEFAULT_PATCH_STORAGE_KEY
): void {
    if (!browser || !storageKey) return;
    try {
        localStorage.setItem(storageKey, JSON.stringify(patch));
    } catch {
        // Ignore storage quota or security restrictions
    }
}

/**
 * Removes any saved `SynthPatch` from `localStorage` under `storageKey`.
 */
export function clearStoredPatch(storageKey = DEFAULT_PATCH_STORAGE_KEY): void {
    if (!browser || !storageKey) return;
    try {
        localStorage.removeItem(storageKey);
    } catch {
        // Ignore storage restrictions
    }
}
