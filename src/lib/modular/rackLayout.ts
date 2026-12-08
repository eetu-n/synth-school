import type {
  LayoutedModuleNode,
  ModuleNode,
  NodeMeasurements,
  NodePorts,
  RackAxis,
  Vec2
} from './types';
import {
  DESKTOP_CARD_WIDTH,
  JACK_LENGTH,
  MOBILE_CARD_WIDTH,
  MOBILE_HANDLE_OFFSET_X
} from './geometry';

const DESKTOP_PHASE_SPACING = 700;
const DESKTOP_SIBLING_SPACING = 275;
const DESKTOP_START_X = 125;
const DESKTOP_OUTPUT_SPACING = 36;

const MOBILE_PHASE_SPACING = 500;
const MOBILE_SIBLING_SPACING = 280;
const MOBILE_PADDING_X = 55;

const CARD_CENTER_Y_OFFSET = 50;

export interface RackLayoutResult {
  layoutedNodes: LayoutedModuleNode[];
  rackWidth: number;
  rackHeight: number;
}

/**
 * Computes input and output port positions and directions for a module node.
 *
 * @param position - Top-left position of the module card.
 * @param axis - Rack layout axis (`'x'` or `'y'`).
 * @param outputCount - Number of output ports on the module.
 * @param measured - Optional measured dimensions of the module card.
 * @returns Input and output port descriptors.
 */
export function computeNodePorts(
  position: Vec2,
  axis: RackAxis,
  outputCount: number,
  measured?: NodeMeasurements
): NodePorts {
  if (axis === 'y') {
    const bottomOffset = measured ? measured.platformBottom : CARD_CENTER_Y_OFFSET * 2;
    const width = measured?.width ?? MOBILE_CARD_WIDTH;
    const startX = position.x + MOBILE_HANDLE_OFFSET_X;
    const endX = position.x + width - MOBILE_HANDLE_OFFSET_X;
    const outputs = Array.from({ length: outputCount }, (_, i) => ({
      pos: {
        x: outputCount === 1 ? startX : startX + ((endX - startX) * i) / (outputCount - 1),
        y: position.y
      },
      dir: { x: 0, y: -1 }
    }));

    return {
      input: {
        pos: {
          x: position.x + MOBILE_HANDLE_OFFSET_X,
          y: position.y + bottomOffset + JACK_LENGTH
        },
        dir: { x: 0, y: 1 }
      },
      outputs
    };
  }

  const width = measured?.width ?? DESKTOP_CARD_WIDTH;
  const chassisHeight = measured?.chassisHeight ?? CARD_CENTER_Y_OFFSET * 2;
  const centerY = position.y + chassisHeight / 2;
  const spacing =
    outputCount > 1
      ? Math.min(DESKTOP_OUTPUT_SPACING, Math.max(24, (chassisHeight - 28) / (outputCount - 1)))
      : 0;
  const outputs = Array.from({ length: outputCount }, (_, i) => ({
    pos: {
      x: position.x + width,
      y: centerY + (i - (outputCount - 1) / 2) * spacing
    },
    dir: { x: 1, y: 0 }
  }));

  return {
    input: {
      pos: { x: position.x - JACK_LENGTH, y: centerY },
      dir: { x: -1, y: 0 }
    },
    outputs
  };
}

/**
 * Computes positions, ports, and bounds for all module nodes in the rack.
 *
 * @param nodes - Module nodes to lay out.
 * @param containerWidth - Available rack container width in pixels.
 * @param containerHeight - Available rack container height in pixels.
 * @param axis - Rack layout axis (`'x'` or `'y'`).
 * @param measurements - Optional map of measured module card dimensions.
 * @returns Computed node positions, ports, and total rack bounds.
 */
export function computeRackLayout(
  nodes: ModuleNode[],
  containerWidth: number,
  containerHeight: number,
  axis: RackAxis,
  measurements?: Record<string, NodeMeasurements>
): RackLayoutResult {
  const nodesByPhase = new Map<number, ModuleNode[]>();
  for (const node of nodes) {
    const list = nodesByPhase.get(node.phase) ?? [];
    list.push(node);
    nodesByPhase.set(node.phase, list);
  }

  const sortedPhases = Array.from(nodesByPhase.keys()).sort((a, b) => a - b);
  const numPhases = sortedPhases.length;
  const height = containerHeight > 0 ? containerHeight : 500;
  const centerY = height / 2 - CARD_CENTER_Y_OFFSET;

  let mobileRackWidth = containerWidth;
  if (axis === 'y') {
    let maxRowWidth = 0;
    for (const siblings of nodesByPhase.values()) {
      const rowWidth = (siblings.length - 1) * MOBILE_SIBLING_SPACING + MOBILE_CARD_WIDTH;
      if (rowWidth > maxRowWidth) {
        maxRowWidth = rowWidth;
      }
    }
    if (maxRowWidth > 0) {
      mobileRackWidth = Math.max(containerWidth, maxRowWidth + MOBILE_PADDING_X * 2);
    }
  }

  const layoutedNodes: LayoutedModuleNode[] = nodes.map((node) => {
    let position = node.position;

    if (!position) {
      const phaseIndex = sortedPhases.indexOf(node.phase);
      const siblings = nodesByPhase.get(node.phase) ?? [node];
      const nodeIndex = siblings.indexOf(node);
      const count = siblings.length;

      if (axis === 'y') {
        // Bottom-up: Phase 1 at bottom, higher phases stacked above
        const invertedPhaseIndex = numPhases - 1 - phaseIndex;
        const rowWidth = (count - 1) * MOBILE_SIBLING_SPACING + MOBILE_CARD_WIDTH;
        const rowStartX = (mobileRackWidth - rowWidth) / 2;
        position = {
          x: rowStartX + nodeIndex * MOBILE_SIBLING_SPACING,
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
      ports: computeNodePorts(position, axis, node.targets?.length ?? 0, measurements?.[node.id])
    };
  });

  let rackWidth: number;
  let rackHeight: number;

  if (axis === 'y') {
    let maxRight = 0;
    let maxY = 0;
    for (const node of layoutedNodes) {
      const cardWidth = measurements?.[node.id]?.width ?? MOBILE_CARD_WIDTH;
      const right = node.position.x + cardWidth;
      if (right > maxRight) {
        maxRight = right;
      }
      if (node.position.y > maxY) {
        maxY = node.position.y;
      }
    }
    rackWidth =
      maxRight > 0 ? Math.max(mobileRackWidth, maxRight + MOBILE_PADDING_X) : mobileRackWidth;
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
