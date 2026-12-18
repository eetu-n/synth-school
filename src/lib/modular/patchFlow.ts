import type { Edge, Node } from "@xyflow/svelte";
import { formatPortRef, getEdgeKind, parsePortRef } from "./graph";
import { MODULES, resolveNodeParams } from "./modules";
import type {
    ModuleType,
    ParamValue,
    PatchEdgeSpec,
    PortKind,
    SynthPatch
} from "./types";

export type PatchNodeData = {
    type: ModuleType;
    params: Record<string, ParamValue>;
};

export type PatchFlowNode = Node<PatchNodeData, "module">;
export type PatchFlowEdge = Edge;

/**
 * Returns the CSS class styling a Svelte Flow edge by `PortKind`.
 */
export function edgeClassForKind(kind: PortKind): string {
    return `patch-edge-${kind}`;
}

/**
 * Returns a deterministic Svelte Flow edge ID for a source and target endpoint pair.
 */
export function formatEdgeId(
    source: string,
    sourceHandle: string,
    target: string,
    targetHandle: string
): string {
    return `e:${source}.${sourceHandle}->${target}.${targetHandle}`;
}

/**
 * Converts a `SynthPatch` into Svelte Flow nodes and styled edges.
 */
export function patchToFlow(patch: SynthPatch): {
    nodes: PatchFlowNode[];
    edges: PatchFlowEdge[];
} {
    const nodes: PatchFlowNode[] = [];

    patch.nodes.forEach((spec, index) => {
        if (!Object.hasOwn(MODULES, spec.type)) return;
        nodes.push({
            id: spec.id,
            type: "module",
            position: spec.pos
                ? { x: spec.pos[0], y: spec.pos[1] }
                : { x: (index % 4) * 260, y: Math.floor(index / 4) * 220 },
            data: {
                type: spec.type,
                params: resolveNodeParams(spec.type, spec.params)
            }
        });
    });

    const edges: PatchFlowEdge[] = [];
    const seen = new Set<string>();
    const validPatch: SynthPatch = {
        v: 1,
        nodes: nodes.map((n) => ({ id: n.id, type: n.data.type, params: n.data.params })),
        edges: []
    };

    for (const edge of patch.edges) {
        const kind = getEdgeKind(validPatch, edge);
        if (!kind) continue;

        const src = parsePortRef(edge[0]);
        const tgt = parsePortRef(edge[1]);
        if (!src || !tgt) continue;

        const id = formatEdgeId(src.nodeId, src.portId, tgt.nodeId, tgt.portId);
        if (seen.has(id)) continue;
        seen.add(id);

        edges.push({
            id,
            source: src.nodeId,
            sourceHandle: src.portId,
            target: tgt.nodeId,
            targetHandle: tgt.portId,
            class: edgeClassForKind(kind)
        });
    }

    return { nodes, edges };
}

/**
 * Converts Svelte Flow nodes and edges back into a clean `SynthPatch`.
 */
export function flowToPatch(
    nodes: readonly PatchFlowNode[],
    edges: readonly PatchFlowEdge[]
): SynthPatch {
    const nodeIds = new Set(nodes.map((n) => n.id));
    const seen = new Set<string>();
    const patchEdges: PatchEdgeSpec[] = [];

    for (const edge of edges) {
        if (
            !nodeIds.has(edge.source) ||
            !nodeIds.has(edge.target) ||
            !edge.sourceHandle ||
            !edge.targetHandle
        ) {
            continue;
        }
        const sourceRef = formatPortRef(edge.source, edge.sourceHandle);
        const targetRef = formatPortRef(edge.target, edge.targetHandle);
        const key = `${sourceRef}->${targetRef}`;
        if (seen.has(key)) continue;
        seen.add(key);
        patchEdges.push([sourceRef, targetRef]);
    }

    return {
        v: 1,
        nodes: nodes.map((n) => ({
            id: n.id,
            type: n.data.type,
            params: resolveNodeParams(n.data.type, n.data.params),
            pos: [Math.round(n.position.x), Math.round(n.position.y)]
        })),
        edges: patchEdges
    };
}
