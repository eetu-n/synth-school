import type { ModuleNode, PatchMap } from './types';

/**
 * Returns whether a patch cable can connect `sourceId` to `targetId` given the current graph.
 *
 * @param nodes - All module nodes in the rack.
 * @param activePatches - Current map of target node IDs to source node IDs.
 * @param sourceId - ID of the source module node.
 * @param targetId - ID of the target module node.
 * @returns `true` if the connection is valid and the target is not already patched.
 */
export function canConnect(
  nodes: ModuleNode[],
  activePatches: PatchMap,
  sourceId: string,
  targetId: string
): boolean {
  if (sourceId === targetId || Object.hasOwn(activePatches, targetId)) return false;
  const sourceNode = nodes.find((n) => n.id === sourceId);
  if (!sourceNode?.targets?.includes(targetId)) return false;
  return nodes.some((n) => n.id === targetId);
}

/**
 * Computes the set of module node IDs unlocked by breadth-first traversal from the first phase.
 *
 * @param nodes - All module nodes in the rack.
 * @param effectivePatches - Active patches (including any in-progress preview patch).
 * @returns Set of unlocked module node IDs.
 */
export function computeUnlockedNodes(nodes: ModuleNode[], effectivePatches: PatchMap): Set<string> {
  if (nodes.length === 0) return new Set();
  const firstPhase = Math.min(...nodes.map((n) => n.phase));
  const unlocked = new Set<string>();
  const queue: string[] = [];

  for (const node of nodes) {
    if (node.phase === firstPhase) {
      unlocked.add(node.id);
      queue.push(node.id);
    }
  }

  const patchEntries = Object.entries(effectivePatches);
  while (queue.length > 0) {
    const currentId = queue.shift()!;
    for (const [targetId, patch] of patchEntries) {
      if (patch.sourceId === currentId && !unlocked.has(targetId)) {
        unlocked.add(targetId);
        queue.push(targetId);
      }
    }
  }

  return unlocked;
}

/**
 * Returns whether a specific output index on `sourceId` is already used by any patch.
 */
export function isOutputPatched(
  patches: PatchMap,
  sourceId: string,
  outputIndex: number
): boolean {
  return Object.values(patches).some(
    (p) => p.sourceId === sourceId && p.outputIndex === outputIndex
  );
}

/**
 * Returns target node IDs eligible for connection: valid targets of `dragSourceId` while dragging,
 * or locked nodes reachable from any unlocked module while idle.
 */
export function computeConnectableNodes(
  nodes: ModuleNode[],
  activePatches: PatchMap,
  unlockedNodeIds: Set<string>,
  dragSourceId: string | null,
  eligibleSourceIds: ReadonlySet<string> = unlockedNodeIds
): Set<string> {
  if (dragSourceId) {
    return new Set(
      nodes
        .filter((n) => canConnect(nodes, activePatches, dragSourceId, n.id))
        .map((n) => n.id)
    );
  }

  return new Set(
    nodes
      .filter(
        (n) =>
          !unlockedNodeIds.has(n.id) &&
          nodes.some(
            (src) =>
              eligibleSourceIds.has(src.id) &&
              canConnect(nodes, activePatches, src.id, n.id)
          )
      )
      .map((n) => n.id)
  );
}

/**
 * Finds the first valid target ID for an output, preferring the target at `outputIndex`.
 */
export function findFirstValidTarget(
  nodes: ModuleNode[],
  activePatches: PatchMap,
  sourceId: string,
  outputIndex: number
): string | null {
  const sourceNode = nodes.find((n) => n.id === sourceId);
  const preferredTargetId = sourceNode?.targets?.[outputIndex];
  if (preferredTargetId && canConnect(nodes, activePatches, sourceId, preferredTargetId)) {
    return preferredTargetId;
  }
  for (const node of nodes) {
    if (canConnect(nodes, activePatches, sourceId, node.id)) {
      return node.id;
    }
  }
  return null;
}
