import { MODULES, getPortDef } from "./modules";
import type {
    ModuleType,
    PatchEdgeSpec,
    PortKind,
    PortRef,
    SynthPatch
} from "./types";

/**
 * Parses a `"nodeId.portId"` endpoint string, or returns `null` when malformed.
 */
export function parsePortRef(ref: string): PortRef | null {
    const dot = ref.indexOf(".");
    if (dot <= 0 || dot >= ref.length - 1) return null;
    const nodeId = ref.slice(0, dot);
    const portId = ref.slice(dot + 1);
    if (!nodeId || !portId || portId.includes(".")) return null;
    return { nodeId, portId };
}

/**
 * Formats a node ID and port ID as `"nodeId.portId"`.
 */
export function formatPortRef(nodeId: string, portId: string): string {
    return `${nodeId}.${portId}`;
}

function resolvePortKind(sourceKind: PortKind, targetKind: PortKind): PortKind | null {
    if (sourceKind === targetKind) return targetKind;
    if (sourceKind === "audio" && targetKind === "cv") return "cv";
    return null;
}

/**
 * Resolves the effective `PortKind` for a valid edge in `patch`, or `null` when endpoints mismatch or are missing.
 */
export function getEdgeKind(patch: SynthPatch, edge: PatchEdgeSpec): PortKind | null {
    const src = parsePortRef(edge[0]);
    const tgt = parsePortRef(edge[1]);
    if (!src || !tgt) return null;

    const srcNode = patch.nodes.find((n) => n.id === src.nodeId);
    const tgtNode = patch.nodes.find((n) => n.id === tgt.nodeId);
    if (!srcNode || !tgtNode) return null;

    const srcPort = getPortDef(srcNode.type, src.portId, "output");
    const tgtPort = getPortDef(tgtNode.type, tgt.portId, "input");
    if (!srcPort || !tgtPort) return null;

    return resolvePortKind(srcPort.kind, tgtPort.kind);
}

/**
 * Validates whether a new connection from `sourceRef` to `targetRef` is permitted in `patch`.
 * Rejects incompatible port kinds, duplicates, self-loops, and directed audio/CV feedback cycles.
 */
export function canConnect(patch: SynthPatch, sourceRef: string, targetRef: string): boolean {
    const src = parsePortRef(sourceRef);
    const tgt = parsePortRef(targetRef);
    if (!src || !tgt || src.nodeId === tgt.nodeId) return false;

    const srcNode = patch.nodes.find((n) => n.id === src.nodeId);
    const tgtNode = patch.nodes.find((n) => n.id === tgt.nodeId);
    if (!srcNode || !tgtNode) return false;

    const srcPort = getPortDef(srcNode.type, src.portId, "output");
    const tgtPort = getPortDef(tgtNode.type, tgt.portId, "input");
    if (!srcPort || !tgtPort) return false;

    const edgeKind = resolvePortKind(srcPort.kind, tgtPort.kind);
    if (!edgeKind) return false;

    if (patch.edges.some(([s, t]) => s === sourceRef && t === targetRef)) {
        return false;
    }

    if (
        (edgeKind === "audio" || edgeKind === "cv") &&
        reachesSignalNode(patch, tgt.nodeId, src.nodeId)
    ) {
        return false;
    }

    return true;
}

function reachesSignalNode(patch: SynthPatch, startId: string, goalId: string): boolean {
    const adj = new Map<string, string[]>();
    for (const edge of patch.edges) {
        const kind = getEdgeKind(patch, edge);
        if (kind !== "audio" && kind !== "cv") continue;
        const src = parsePortRef(edge[0]);
        const tgt = parsePortRef(edge[1]);
        if (!src || !tgt) continue;
        const list = adj.get(src.nodeId) ?? [];
        list.push(tgt.nodeId);
        adj.set(src.nodeId, list);
    }

    const visited = new Set<string>([startId]);
    const queue = [startId];
    while (queue.length > 0) {
        const curr = queue.shift()!;
        if (curr === goalId) return true;
        for (const next of adj.get(curr) ?? []) {
            if (!visited.has(next)) {
                visited.add(next);
                queue.push(next);
            }
        }
    }
    return false;
}

/**
 * Allocates the smallest unused `${idPrefix}${n}` identifier (`n >= 1`) for `type`.
 */
export function createNodeId(patch: SynthPatch, type: ModuleType): string {
    const used = new Set(patch.nodes.map((n) => n.id));
    const prefix = MODULES[type].idPrefix;
    let index = 1;
    while (used.has(`${prefix}${index}`)) {
        index++;
    }
    return `${prefix}${index}`;
}
