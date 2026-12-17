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

const MOBILE_MIN_PHASE_SPACING = 320;
const MOBILE_MAX_PHASE_SPACING = 500;
const MOBILE_PHASE_SPACING_RATIO = 0.52;
export const MOBILE_SIBLING_SPACING = 280;
const MOBILE_EDGE_PADDING = 24;
const MOBILE_TOP_OFFSET = 70;
const MOBILE_BAND_PAD_TOP = 100;
const MOBILE_BAND_PAD_BOTTOM = 120;

const CARD_CENTER_Y_OFFSET = 50;

export interface ScrollablePhaseBand {
  phase: number;
  top: number;
  bottom: number;
  maxScroll: number;
}

export interface RackLayoutResult {
  layoutedNodes: LayoutedModuleNode[];
  rackWidth: number;
  rackHeight: number;
  scrollablePhases: ScrollablePhaseBand[];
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

function computeMobilePhaseSpacing(containerHeight: number): number {
  if (containerHeight <= 0) return MOBILE_MAX_PHASE_SPACING;
  return Math.max(
    MOBILE_MIN_PHASE_SPACING,
    Math.min(MOBILE_MAX_PHASE_SPACING, Math.round(containerHeight * MOBILE_PHASE_SPACING_RATIO))
  );
}

/**
 * Computes positions, ports, and bounds for all module nodes in the rack.
 *
 * @param nodes - Module nodes to lay out.
 * @param containerWidth - Available rack container width in pixels.
 * @param containerHeight - Available rack container height in pixels.
 * @param axis - Rack layout axis (`'x'` or `'y'`).
 * @param measurements - Optional map of measured module card dimensions.
 * @param phaseScrollX - Optional horizontal scroll offsets per phase for vertical layouts.
 * @returns Computed node positions, ports, total rack bounds, and scrollable mobile phase bands.
 */
export function computeRackLayout(
  nodes: ModuleNode[],
  containerWidth: number,
  containerHeight: number,
  axis: RackAxis,
  measurements?: Record<string, NodeMeasurements>,
  phaseScrollX?: Record<number, number>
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
  const mobilePhaseSpacing = computeMobilePhaseSpacing(containerHeight);

  const scrollablePhases: ScrollablePhaseBand[] = [];
  const mobilePhaseRows = new Map<number, { rowStartX: number; rowY: number }>();

  if (axis === 'y') {
    const viewportWidth =
      containerWidth > 0 ? containerWidth : MOBILE_CARD_WIDTH + MOBILE_EDGE_PADDING * 2;

    for (let phaseIndex = 0; phaseIndex < numPhases; phaseIndex++) {
      const phase = sortedPhases[phaseIndex];
      const siblings = nodesByPhase.get(phase) ?? [];
      const count = siblings.length;
      const rowWidth = (count - 1) * MOBILE_SIBLING_SPACING + MOBILE_CARD_WIDTH;
      // Bottom-up: Phase 1 at bottom, higher phases stacked above
      const rowY = MOBILE_TOP_OFFSET + (numPhases - 1 - phaseIndex) * mobilePhaseSpacing;
      const canScroll = count > 1 && rowWidth + MOBILE_EDGE_PADDING * 2 > viewportWidth;

      let rowStartX: number;
      if (canScroll) {
        const edgePad = Math.max(MOBILE_EDGE_PADDING, (viewportWidth - MOBILE_CARD_WIDTH) / 2);
        const maxScroll = Math.max(0, rowWidth + edgePad * 2 - viewportWidth);
        const scroll = Math.max(0, Math.min(maxScroll, phaseScrollX?.[phase] ?? 0));
        rowStartX = edgePad - scroll;

        const maxPlatformBottom = Math.max(
          ...siblings.map((n) => measurements?.[n.id]?.platformBottom ?? CARD_CENTER_Y_OFFSET * 2)
        );
        scrollablePhases.push({
          phase,
          top: rowY - MOBILE_BAND_PAD_TOP,
          bottom: Math.min(
            rowY + mobilePhaseSpacing - 120,
            rowY + maxPlatformBottom + JACK_LENGTH + MOBILE_BAND_PAD_BOTTOM
          ),
          maxScroll
        });
      } else {
        rowStartX = (viewportWidth - rowWidth) / 2;
      }

      mobilePhaseRows.set(phase, { rowStartX, rowY });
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
        const row = mobilePhaseRows.get(node.phase)!;
        position = {
          x: row.rowStartX + nodeIndex * MOBILE_SIBLING_SPACING,
          y: row.rowY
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
    let maxY = 0;
    for (const node of layoutedNodes) {
      if (node.position.y > maxY) {
        maxY = node.position.y;
      }
    }
    rackWidth = containerWidth;
    rackHeight = Math.max(containerHeight, maxY + mobilePhaseSpacing);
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

  return { layoutedNodes, rackWidth, rackHeight, scrollablePhases };
}
