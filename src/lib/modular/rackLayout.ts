import type {
  LayoutedModuleNode,
  ModuleNode,
  NodeMeasurements,
  NodePorts,
  RackAxis,
  Vec2
} from './types';
import {
  DESKTOP_START_X,
  DESKTOP_PHASE_SPACING,
  DESKTOP_SIBLING_SPACING,
  MOBILE_PHASE_SPACING,
  MOBILE_SIBLING_SPACING,
  CARD_CENTER_Y_OFFSET,
  MOBILE_HANDLE_OFFSET_X,
  DESKTOP_CARD_MIN_WIDTH,
  JACK_LENGTH
} from './constants';

export interface RackLayoutResult {
  layoutedNodes: LayoutedModuleNode[];
  rackWidth: number;
  rackHeight: number;
}

export function computeNodePorts(
  position: Vec2,
  axis: RackAxis,
  measured?: NodeMeasurements
): NodePorts {
  if (axis === 'y') {
    const bottomOffset = measured ? measured.platformBottom : CARD_CENTER_Y_OFFSET * 2;
    return {
      input: {
        pos: {
          x: position.x + MOBILE_HANDLE_OFFSET_X,
          y: position.y + bottomOffset + JACK_LENGTH
        },
        dir: { x: 0, y: 1 },
        angleDeg: 90
      },
      output: {
        pos: {
          x: position.x + MOBILE_HANDLE_OFFSET_X,
          y: position.y
        },
        dir: { x: 0, y: -1 },
        angleDeg: -90
      }
    };
  }

  const width = measured?.width ?? DESKTOP_CARD_MIN_WIDTH;
  const centerY = position.y + (measured ? measured.chassisHeight / 2 : CARD_CENTER_Y_OFFSET);

  return {
    input: {
      pos: { x: position.x - JACK_LENGTH, y: centerY },
      dir: { x: -1, y: 0 },
      angleDeg: 180
    },
    output: {
      pos: { x: position.x + width, y: centerY },
      dir: { x: 1, y: 0 },
      angleDeg: 0
    }
  };
}

export function computeRackLayout(
  nodes: ModuleNode[],
  containerWidth: number,
  containerHeight: number,
  axis: RackAxis,
  measurements?: Record<string, NodeMeasurements>
): RackLayoutResult {
  const nodesByPhase = new Map<number, ModuleNode[]>();
  for (const node of nodes) {
    const p = node.phase ?? 1;
    const list = nodesByPhase.get(p) ?? [];
    list.push(node);
    nodesByPhase.set(p, list);
  }

  const sortedPhases = Array.from(nodesByPhase.keys()).sort((a, b) => a - b);
  const numPhases = sortedPhases.length;
  const height = containerHeight > 0 ? containerHeight : 500;
  const centerY = height / 2 - CARD_CENTER_Y_OFFSET;

  const layoutedNodes: LayoutedModuleNode[] = nodes.map((node) => {
    let position = node.position;

    if (!position) {
      const p = node.phase ?? 1;
      const phaseIndex = sortedPhases.indexOf(p);
      const siblings = nodesByPhase.get(p) ?? [node];
      const nodeIndex = siblings.indexOf(node);
      const count = siblings.length;

      if (axis === 'y') {
        // Bottom-up: Phase 1 at bottom, higher phases stacked above
        const invertedPhaseIndex = numPhases - 1 - phaseIndex;
        const baseX = Math.max(55, (containerWidth - MOBILE_SIBLING_SPACING) / 2);
        position = {
          x: baseX + (nodeIndex - (count - 1) / 2) * MOBILE_SIBLING_SPACING,
          y: 70 + invertedPhaseIndex * MOBILE_PHASE_SPACING
        };
      } else {
        position = {
          x: DESKTOP_START_X + phaseIndex * DESKTOP_PHASE_SPACING,
          y: centerY + (nodeIndex - (count - 1) / 2) * DESKTOP_SIBLING_SPACING
        };
      }
    }

    return {
      ...node,
      position,
      ports: computeNodePorts(position, axis, measurements?.[node.id])
    };
  });

  let rackWidth: number;
  let rackHeight: number;

  if (axis === 'y') {
    rackWidth = containerWidth;
    let maxY = 0;
    for (const node of layoutedNodes) {
      if (node.position.y > maxY) {
        maxY = node.position.y;
      }
    }
    rackHeight = Math.max(containerHeight, maxY + MOBILE_PHASE_SPACING);
  } else {
    let maxX = 0;
    for (const node of layoutedNodes) {
      if (node.position.x > maxX) {
        maxX = node.position.x;
      }
    }
    rackWidth = Math.max(containerWidth, maxX + 650);
    rackHeight = Math.max(containerHeight, 500);
  }

  return { layoutedNodes, rackWidth, rackHeight };
}
