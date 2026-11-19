import type { ModuleNode, PatchMap } from './types';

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
    for (const [targetId, sourceId] of patchEntries) {
      if (sourceId === currentId && !unlocked.has(targetId)) {
        unlocked.add(targetId);
        queue.push(targetId);
      }
    }
  }

  return unlocked;
}

export function countOutgoingPatches(activePatches: PatchMap, sourceId: string): number {
  let count = 0;
  for (const source of Object.values(activePatches)) {
    if (source === sourceId) count++;
  }
  return count;
}

export function hasAvailableOutput(
  node: ModuleNode,
  activePatches: PatchMap,
  unlockedIds: Set<string>,
  activeDragSourceId: string | null
): boolean {
  if (!unlockedIds.has(node.id)) return false;
  const maxOutputs = node.targets?.length ?? 0;
  const usedOutputs =
    countOutgoingPatches(activePatches, node.id) + (activeDragSourceId === node.id ? 1 : 0);
  return usedOutputs < maxOutputs;
}
