import { Tween } from 'svelte/motion';
import type {
  LayoutedModuleNode,
  ModuleNode,
  NodeMeasurements,
  PatchMap,
  Port,
  RackAxis,
  Vec2
} from './types';
import { prefersReducedMotion } from '$lib/utils/reducedMotion';
import { computeRackLayout, type RackLayoutResult } from './rackLayout';
import {
  canConnect,
  computeConnectableNodes,
  computeUnlockedNodes,
  findFirstValidTarget,
  isOutputPatched
} from './patchGraph';
import { evaluatePortSnap, type SnapResult } from './plugInsertion';
import { InsertionFeedback } from './insertionFeedback.svelte';

const MOBILE_BREAKPOINT_PX = 768;
const RECONNECT_UNLOCK_SCRUB = 0.5;
const SNAP_COMMIT_THRESHOLD = 0.98;
const SNAP_MIN_DURATION_MS = 300;
const SNAP_MAX_DURATION_MS = 850;
const WHEEL_LINE_DELTA_PX = 20;

function snapInEasing(t: number): number {
  return 0.45 * t + 0.15 * t * t + 0.4 * t * t * t;
}

export interface DragState {
  type: 'new' | 'reconnect';
  sourceId: string;
  outputIndex: number;
  /** Target node the cable was unplugged from when `type === 'reconnect'`. */
  originalTargetId?: string;
  to: Vec2;
  hoveredTargetId: string | null;
  /** Combined alignment (`0..0.5`) and jack insertion (`0.5..1`) progress. */
  scrub: number;
  /** True once the plug tip has entered the jack mouth closely enough to allow axial insertion. */
  insertUnlocked: boolean;
}

/** Snapshot captured on pointer release to drive the snap-in completion tween. */
interface SnapOrigin {
  startScrub: number;
  startTo: Vec2;
  targetPos: Vec2;
  sourceId: string;
  outputIndex: number;
  targetId: string;
}

export interface RackControllerConfig {
  getNodes: () => ModuleNode[];
  getPatches: () => PatchMap;
  getUnlockAll?: () => boolean;
  getCompletedNodeIds?: () => ReadonlySet<string>;
  onPatchesChange: (patches: PatchMap) => void;
}

/**
 * Manages pointer dragging, panning, port snapping, and layout state for the modular rack.
 */
export class RackController {
  private config: RackControllerConfig;

  // --- Viewport & layout ---

  containerEl = $state<HTMLElement | null>(null);
  containerWidth = $state(0);
  containerHeight = $state(0);
  isPanning = $state(false);

  private measurements = $state<Record<string, NodeMeasurements>>({});
  private panStart = { x: 0, y: 0, scrollLeft: 0, scrollTop: 0 };
  private capturedPointerId: number | null = null;
  private initialMobileSet = false;

  isMobile = $derived(this.containerWidth > 0 && this.containerWidth < MOBILE_BREAKPOINT_PX);
  axis = $derived<RackAxis>(this.isMobile ? 'y' : 'x');

  private layout: RackLayoutResult = $derived.by(() =>
    computeRackLayout(
      this.config.getNodes(),
      this.containerWidth,
      this.containerHeight,
      this.axis,
      this.measurements
    )
  );
  layoutedNodes: LayoutedModuleNode[] = $derived(this.layout.layoutedNodes);
  rackWidth = $derived(this.layout.rackWidth);
  rackHeight = $derived(this.layout.rackHeight);
  nodeMap = $derived(new Map(this.layoutedNodes.map((n) => [n.id, n])));

  // --- Drag & snap-in animation ---

  activeDrag = $state<DragState | null>(null);

  private snapOrigin = $state<SnapOrigin | null>(null);
  private snapTween = new Tween(0);
  /** Monotonic token invalidates stale tween callbacks if cancelled or interrupted. */
  private snapToken = 0;
  private rearBlockedTargets = new Set<string>();
  private lastWorldPos: Vec2 | null = null;
  readonly feedback = new InsertionFeedback((id) => this.nodeMap.get(id)?.ports.input);

  /** Renders `activeDrag` directly while dragging, or blends alignment then insertion from `snapOrigin` via `snapTween` after release. */
  displayedDrag: DragState | null = $derived.by(() => {
    const drag = this.activeDrag;
    if (!drag) return null;
    const origin = this.snapOrigin;
    if (!origin) return drag;

    const ease = this.snapTween.current;
    const scrub = origin.startScrub + (1 - origin.startScrub) * ease;
    const alignT =
      origin.startScrub >= 0.5
        ? 1
        : Math.min(1, (scrub - origin.startScrub) / (0.5 - origin.startScrub));

    return {
      ...drag,
      scrub,
      to: {
        x: origin.startTo.x + (origin.targetPos.x - origin.startTo.x) * alignT,
        y: origin.startTo.y + (origin.targetPos.y - origin.startTo.y) * alignT
      }
    };
  });

  // --- Patch graph state ---

  /** Committed patches minus the cable currently being reconnected, freeing its original input jack for validation. */
  activePatches: PatchMap = $derived.by(() => {
    const patches = this.config.getPatches();
    const drag = this.activeDrag;
    if (
      drag?.type === 'reconnect' &&
      drag.originalTargetId &&
      Object.hasOwn(patches, drag.originalTargetId)
    ) {
      const next = { ...patches };
      delete next[drag.originalTargetId];
      return next;
    }
    return patches;
  });

  /** Keeps a reconnecting cable active for unlocking while still pushed past the detent at its original jack, preventing the description panel from collapsing on first touch. */
  effectivePatches: PatchMap = $derived.by(() => {
    const drag = this.displayedDrag;
    if (
      drag?.type === 'reconnect' &&
      drag.originalTargetId &&
      drag.hoveredTargetId === drag.originalTargetId &&
      drag.scrub > RECONNECT_UNLOCK_SCRUB
    ) {
      return {
        ...this.activePatches,
        [drag.originalTargetId]: { sourceId: drag.sourceId, outputIndex: drag.outputIndex }
      };
    }
    return this.activePatches;
  });

  unlockedNodeIds: Set<string> = $derived.by(() => {
    const nodes = this.config.getNodes();
    if (this.config.getUnlockAll?.()) {
      return new Set(nodes.map((n) => n.id));
    }
    return computeUnlockedNodes(nodes, this.effectivePatches);
  });

  private eligibleOutputSourceIds: Set<string> = $derived.by(() => {
    if (this.config.getUnlockAll?.() || !this.config.getCompletedNodeIds) {
      return this.unlockedNodeIds;
    }
    const completed = this.config.getCompletedNodeIds();
    return new Set(Array.from(this.unlockedNodeIds).filter((id) => completed.has(id)));
  });

  /** While dragging, highlights all valid inputs for the active source; while idle, highlights locked inputs reachable from any unlocked module. */
  connectableNodeIds: Set<string> = $derived.by(() =>
    computeConnectableNodes(
      this.config.getNodes(),
      this.activePatches,
      this.unlockedNodeIds,
      this.activeDrag?.sourceId ?? null,
      this.eligibleOutputSourceIds
    )
  );

  // --- Lifecycle ---

  constructor(config: RackControllerConfig) {
    this.config = config;
  }

  destroy() {
    this.cancelSnap();
    this.releasePointer();
    this.feedback.destroy();
  }

  // --- Queries ---

  getNode(nodeId: string): LayoutedModuleNode | undefined {
    return this.nodeMap.get(nodeId);
  }

  isNodeUnlocked(nodeId: string): boolean {
    return this.unlockedNodeIds.has(nodeId);
  }

  isConnectable(nodeId: string): boolean {
    return this.connectableNodeIds.has(nodeId);
  }

  isOutputAvailable(sourceId: string, outputIndex: number): boolean {
    if (!this.eligibleOutputSourceIds.has(sourceId)) return false;
    const node = this.nodeMap.get(sourceId);
    if (!node || outputIndex < 0 || outputIndex >= node.ports.outputs.length) return false;
    if (this.activeDrag?.sourceId === sourceId && this.activeDrag.outputIndex === outputIndex) {
      return false;
    }
    return !isOutputPatched(this.activePatches, sourceId, outputIndex);
  }

  getTargetInsertScrub(nodeId: string): number {
    return this.displayedDrag?.hoveredTargetId === nodeId ? this.displayedDrag.scrub : 0;
  }

  getDragTargetDir(drag: DragState, sourcePort: Port): Vec2 {
    const hoveredNode = drag.hoveredTargetId ? this.nodeMap.get(drag.hoveredTargetId) : undefined;
    return hoveredNode
      ? hoveredNode.ports.input.dir
      : { x: -sourcePort.dir.x, y: -sourcePort.dir.y };
  }

  // --- Patch commands ---

  connect(sourceId: string, outputIndex: number, targetId: string): boolean {
    const nodes = this.config.getNodes();
    if (!canConnect(nodes, this.activePatches, sourceId, targetId)) return false;

    const sourceNode = nodes.find((n) => n.id === sourceId);
    if (!sourceNode || outputIndex < 0 || outputIndex >= (sourceNode.targets?.length ?? 0)) {
      return false;
    }
    if (isOutputPatched(this.activePatches, sourceId, outputIndex)) return false;

    this.config.onPatchesChange({
      ...this.activePatches,
      [targetId]: { sourceId, outputIndex }
    });
    this.feedback.commit(targetId);
    return true;
  }

  disconnect(targetId: string) {
    const current = this.config.getPatches();
    if (!Object.hasOwn(current, targetId)) return;
    const next = { ...current };
    delete next[targetId];
    this.config.onPatchesChange(next);
  }

  connectFirstValidTarget(sourceId: string, outputIndex: number): boolean {
    if (!this.isOutputAvailable(sourceId, outputIndex)) return false;
    const targetId = findFirstValidTarget(
      this.config.getNodes(),
      this.activePatches,
      sourceId,
      outputIndex
    );
    return targetId ? this.connect(sourceId, outputIndex, targetId) : false;
  }

  // --- Drag & pointer event handlers ---

  startNewDrag(sourceId: string, outputIndex: number, event: PointerEvent) {
    if (event.button !== 0 || this.isPanning) return;
    this.finishSnapNow();
    if (this.activeDrag || !this.isOutputAvailable(sourceId, outputIndex)) return;

    const to = this.beginPointerDrag(event);
    if (!to) return;

    this.activeDrag = {
      type: 'new',
      sourceId,
      outputIndex,
      to,
      hoveredTargetId: null,
      scrub: 0,
      insertUnlocked: false
    };
  }

  startReconnect(targetId: string, event: PointerEvent) {
    if (event.button !== 0 || this.isPanning) return;
    this.finishSnapNow();
    if (this.activeDrag) return;
    const patch = this.config.getPatches()[targetId];
    const targetNode = this.nodeMap.get(targetId);
    if (!patch || !targetNode) return;

    const world = this.beginPointerDrag(event);
    if (!world) return;

    const { snap } = evaluatePortSnap(world, { x: 0, y: 0 }, targetNode.ports.input, {
      isEngaged: true,
      wasInsertUnlocked: true,
      wasRearBlocked: false
    });

    this.activeDrag = {
      type: 'reconnect',
      sourceId: patch.sourceId,
      outputIndex: patch.outputIndex,
      originalTargetId: targetId,
      to: snap ? snap.to : world,
      hoveredTargetId: snap ? targetId : null,
      scrub: snap ? snap.scrub : 0,
      insertUnlocked: snap ? snap.insertUnlocked : false
    };
    this.feedback.seedLatch(snap ? targetId : null, snap ? snap.scrub : 0);
  }

  handleContainerPointerDown(event: PointerEvent) {
    if (this.activeDrag || this.snapOrigin || event.pointerType === 'touch' || event.button !== 0) {
      return;
    }
    const target = event.target as Element | null;
    if (
      target?.closest('[data-pan-target]') &&
      !target.closest('[data-module-node], a, button, [role="button"]') &&
      this.containerEl
    ) {
      this.isPanning = true;
      this.panStart = {
        x: event.clientX,
        y: event.clientY,
        scrollLeft: this.containerEl.scrollLeft,
        scrollTop: this.containerEl.scrollTop
      };
      this.capturePointer(event.pointerId);
    }
  }

  handlePointerMove(event: PointerEvent) {
    if (!this.containerEl || this.snapOrigin || event.pointerId !== this.capturedPointerId) return;

    if (this.activeDrag) {
      const world = this.clientToWorld(event);
      if (world) this.updateDragSnap(world);
    } else if (this.isPanning) {
      this.updatePan(event);
    }
  }

  handlePointerUp(event: PointerEvent) {
    if (event.pointerId !== this.capturedPointerId) return;
    this.releasePointer();

    if (this.isPanning) {
      this.isPanning = false;
    }

    if (!this.activeDrag || this.snapOrigin) return;

    const drag = this.activeDrag;
    const targetId = drag.hoveredTargetId;
    const targetNode = targetId ? this.nodeMap.get(targetId) : undefined;

    if (targetId && targetNode) {
      if (drag.scrub >= SNAP_COMMIT_THRESHOLD) {
        this.feedback.syncThresholds(targetId, drag.scrub);
        this.connect(drag.sourceId, drag.outputIndex, targetId);
        this.clearDragState();
      } else {
        this.startSnapTween(drag, targetId, targetNode.ports.input.pos);
      }
    } else if (drag.type === 'reconnect' && drag.originalTargetId) {
      this.disconnect(drag.originalTargetId);
      this.clearDragState();
    } else {
      this.clearDragState();
    }
  }

  handlePointerCancel(event: PointerEvent) {
    if (event.pointerId !== this.capturedPointerId) return;
    this.releasePointer();

    if (this.isPanning) {
      this.isPanning = false;
    }

    if (!this.activeDrag || this.snapOrigin) return;
    this.clearDragState();
  }

  handleWheel(event: WheelEvent) {
    if (!this.containerEl || this.axis !== 'x') return;
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      const delta = event.deltaMode === 1 ? event.deltaY * WHEEL_LINE_DELTA_PX : event.deltaY;
      if (delta !== 0) {
        this.containerEl.scrollLeft += delta;
        event.preventDefault();
      }
    }
  }

  // --- Layout & scroll sync ---

  updateMeasurements(id: string, next: NodeMeasurements) {
    const prev = this.measurements[id];
    if (
      prev &&
      prev.width === next.width &&
      prev.chassisHeight === next.chassisHeight &&
      prev.platformBottom === next.platformBottom
    ) {
      return;
    }
    this.measurements[id] = next;
  }

  syncMobileScroll(
    axis: RackAxis,
    containerWidth: number,
    containerHeight: number,
    rackWidth: number,
    rackHeight: number
  ) {
    if (axis !== 'y') {
      this.initialMobileSet = false;
      return;
    }
    if (
      this.containerEl &&
      containerWidth > 0 &&
      containerHeight > 0 &&
      rackWidth > 0 &&
      rackHeight > 0 &&
      !this.initialMobileSet
    ) {
      this.containerEl.scrollTop = this.containerEl.scrollHeight;
      this.containerEl.scrollLeft = Math.max(
        0,
        (this.containerEl.scrollWidth - this.containerEl.clientWidth) / 2
      );
      this.initialMobileSet = true;
    }
  }

  // --- Private helpers ---

  private beginPointerDrag(event: PointerEvent): Vec2 | null {
    event.stopPropagation();
    event.preventDefault();

    const world = this.clientToWorld(event);
    if (!world) return null;

    this.capturePointer(event.pointerId);
    this.rearBlockedTargets.clear();
    this.lastWorldPos = world;
    return world;
  }

  private updateDragSnap(world: Vec2) {
    if (!this.activeDrag) return;

    const velocity: Vec2 = {
      x: this.lastWorldPos ? world.x - this.lastWorldPos.x : 0,
      y: this.lastWorldPos ? world.y - this.lastWorldPos.y : 0
    };
    this.lastWorldPos = world;

    const nodes = this.config.getNodes();
    let matchedTargetId: string | null = null;
    let matchedSnap: SnapResult | null = null;
    let minDistance = Infinity;

    for (const node of this.layoutedNodes) {
      if (node.id === this.activeDrag.sourceId) continue;
      if (!canConnect(nodes, this.activePatches, this.activeDrag.sourceId, node.id)) continue;

      const isEngaged = this.activeDrag.hoveredTargetId === node.id;
      const { snap, rearBlocked } = evaluatePortSnap(world, velocity, node.ports.input, {
        isEngaged,
        wasInsertUnlocked: isEngaged && this.activeDrag.insertUnlocked,
        wasRearBlocked: this.rearBlockedTargets.has(node.id)
      });

      if (rearBlocked) {
        this.rearBlockedTargets.add(node.id);
      } else {
        this.rearBlockedTargets.delete(node.id);
      }

      if (snap && snap.dist < minDistance) {
        minDistance = snap.dist;
        matchedTargetId = node.id;
        matchedSnap = snap;
      }
    }

    if (matchedTargetId && matchedSnap) {
      this.activeDrag.to = matchedSnap.to;
      this.activeDrag.hoveredTargetId = matchedTargetId;
      this.activeDrag.scrub = matchedSnap.scrub;
      this.activeDrag.insertUnlocked = matchedSnap.insertUnlocked;
    } else {
      this.activeDrag.to = world;
      this.activeDrag.hoveredTargetId = null;
      this.activeDrag.scrub = 0;
      this.activeDrag.insertUnlocked = false;
    }
  }

  private updatePan(event: PointerEvent) {
    if (!this.containerEl) return;
    this.containerEl.scrollLeft = this.panStart.scrollLeft - (event.clientX - this.panStart.x);
    if (this.axis === 'y') {
      this.containerEl.scrollTop = this.panStart.scrollTop - (event.clientY - this.panStart.y);
    }
  }

  private startSnapTween(drag: DragState, targetId: string, targetPos: Vec2) {
    const duration = prefersReducedMotion()
      ? 40
      : Math.round(
          SNAP_MIN_DURATION_MS + (1 - drag.scrub) * (SNAP_MAX_DURATION_MS - SNAP_MIN_DURATION_MS)
        );
    const token = ++this.snapToken;
    const origin: SnapOrigin = {
      startScrub: drag.scrub,
      startTo: { ...drag.to },
      targetPos: { ...targetPos },
      sourceId: drag.sourceId,
      outputIndex: drag.outputIndex,
      targetId
    };
    this.snapOrigin = origin;
    this.snapTween.set(0, { duration: 0 });
    this.snapTween.set(1, { duration, easing: snapInEasing }).then(() => {
      if (this.snapToken !== token) return;
      this.snapOrigin = null;
      this.feedback.syncThresholds(origin.targetId, 1);
      this.connect(origin.sourceId, origin.outputIndex, origin.targetId);
      this.clearDragState();
    });
  }

  private clientToWorld(event: PointerEvent): Vec2 | null {
    if (!this.containerEl) return null;
    const rect = this.containerEl.getBoundingClientRect();
    return {
      x: event.clientX - rect.left + this.containerEl.scrollLeft,
      y: event.clientY - rect.top + this.containerEl.scrollTop
    };
  }

  private capturePointer(pointerId: number) {
    this.capturedPointerId = pointerId;
    try {
      this.containerEl?.setPointerCapture?.(pointerId);
    } catch {
      // Ignore synthetic events without an active pointer
    }
  }

  private releasePointer() {
    if (this.capturedPointerId === null) return;
    const pointerId = this.capturedPointerId;
    this.capturedPointerId = null;
    try {
      if (this.containerEl?.hasPointerCapture?.(pointerId)) {
        this.containerEl.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore if capture was already released
    }
  }

  private clearDragState() {
    this.activeDrag = null;
    this.feedback.resetLatch();
    this.rearBlockedTargets.clear();
    this.lastWorldPos = null;
  }

  private cancelSnap() {
    this.snapToken++;
    this.snapOrigin = null;
    this.snapTween.set(0, { duration: 0 });
  }

  /** Commits an in-flight snap immediately if the user starts another drag before the tween finishes. */
  private finishSnapNow() {
    if (!this.snapOrigin) return;
    const origin = this.snapOrigin;
    this.cancelSnap();
    this.connect(origin.sourceId, origin.outputIndex, origin.targetId);
    this.clearDragState();
  }
}
