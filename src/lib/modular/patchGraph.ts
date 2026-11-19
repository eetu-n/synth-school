import type { ModuleNode, PatchMap } from './types';

export function getSortedPhases(nodes: ModuleNode[]): number[] {
  return Array.from(new Set(nodes.map((n) => n.phase ?? 1))).sort((a, b) => a - b);
}

export function canConnect(
  nodes: ModuleNode[],
  activePatches: PatchMap,
  sourceId: string,
  targetId: string
): boolean {
  if (!sourceId || !targetId || sourceId === targetId) return false;
  if (Object.hasOwn(activePatches, targetId)) return false;

  const sourceNode = nodes.find((n) => n.id === sourceId);
  const targetNode = nodes.find((n) => n.id === targetId);
  if (!sourceNode || !targetNode) return false;

  if (sourceNode.targets !== undefined) {
    return sourceNode.targets.includes(targetId);
  }

  const sortedPhases = getSortedPhases(nodes);
  const sourceIndex = sortedPhases.indexOf(sourceNode.phase ?? 1);
  const targetIndex = sortedPhases.indexOf(targetNode.phase ?? 1);
  return sourceIndex !== -1 && targetIndex === sourceIndex + 1;
}

export function computeUnlockedNodes(nodes: ModuleNode[], effectivePatches: PatchMap): Set<string> {
  const sortedPhases = getSortedPhases(nodes);
  const firstPhase = sortedPhases[0] ?? 1;
  const unlocked = new Set<string>();
  const queue: string[] = [];

  for (const node of nodes) {
    if ((node.phase ?? 1) === firstPhase) {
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
  activeDragSourceId?: string | null
): boolean {
  if (!unlockedIds.has(node.id)) return false;
  const maxOutputs = node.outputs ?? 1;
  const usedOutputs =
    countOutgoingPatches(activePatches, node.id) + (activeDragSourceId === node.id ? 1 : 0);
  return usedOutputs < maxOutputs;
}

export function computeNextTargets(
  nodes: ModuleNode[],
  activePatches: PatchMap,
  unlockedIds: Set<string>,
  activeDragSourceId?: string | null
): Set<string> {
  const targets = new Set<string>();

  if (activeDragSourceId) {
    for (const node of nodes) {
      if (canConnect(nodes, activePatches, activeDragSourceId, node.id)) {
        targets.add(node.id);
      }
    }
    return targets;
  }

  const availableSources = nodes.filter((node) =>
    hasAvailableOutput(node, activePatches, unlockedIds)
  );

  for (const node of nodes) {
    if (unlockedIds.has(node.id) || Object.hasOwn(activePatches, node.id)) continue;
    if (availableSources.some((source) => canConnect(nodes, activePatches, source.id, node.id))) {
      targets.add(node.id);
    }
  }

  return targets;
}
