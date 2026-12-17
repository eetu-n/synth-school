import { Tween } from 'svelte/motion';
import type { ModuleNode, PatchMap, PlugPose, Port, Vec2 } from './types';
import { prefersReducedMotion } from '$lib/utils/reducedMotion';
import {
  canConnect,
  computeConnectableNodes,
  computeUnlockedNodes,
  findFirstValidTarget,
  isOutputPatched
} from './patchGraph';
import { evaluatePortSnap, type SnapResult } from './plugInsertion';
import { computeCableVisuals, estimateCurveLength, type CableCurve } from './cableGeometry';
import { InsertionFeedback } from './effects/insertionFeedback.svelte';
import { RackViewport } from './rackViewport.svelte';

const RECONNECT_UNLOCK_SCRUB = 0.5;
const SNAP_COMMIT_THRESHOLD = 0.98;
const SNAP_MIN_DURATION_MS = 300;
const SNAP_MAX_DURATION_MS = 850;
const RETRACT_MIN_DURATION_MS = 95;
const RETRACT_MAX_DURATION_MS = 175;
const RETRACT_LENGTH_REF_PX = 700;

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

/** Snapshot and tween state for a released cable snaking back into its output slot. */
export interface RetractingCable {
  id: number;
  sourceId: string;
  outputIndex: number;
  startCurve: CableCurve;
  startPose: PlugPose;
  tween: Tween<number>;
}

export interface RackControllerConfig {
  getNodes: () => ModuleNode[];
  getPatches: () => PatchMap;
  getUnlockAll?: () => boolean;
  getCompletedNodeIds?: () => ReadonlySet<string>;
  onPatchesChange: (patches: PatchMap) => void;
}

/**
 * Coordinates patch graph state, cable drag/snap lifecycle, and pointer dispatch for the modular rack.
 */
export class RackController {
  private config: RackControllerConfig;
  readonly viewport: RackViewport;
  readonly feedback: InsertionFeedback;

  // --- Drag & snap-in animation ---

  activeDrag = $state<DragState | null>(null);
  retractingCables = $state<RetractingCable[]>([]);

  private snapOrigin = $state<SnapOrigin | null>(null);
  private snapTween = new Tween(0);
  /** Monotonic token invalidates stale tween callbacks if cancelled or interrupted. */
  private snapToken = 0;
  private retractIdSeq = 0;
  private rearBlockedTargets = new Set<string>();
  private lastWorldPos: Vec2 | null = null;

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
    this.viewport = new RackViewport(() => this.config.getNodes());
    this.feedback = new InsertionFeedback((id) => this.viewport.nodeMap.get(id)?.ports.input);
  }

  destroy() {
    this.cancelSnap();
    this.cancelAllRetracts();
    this.viewport.destroy();
    this.feedback.destroy();
  }

  // --- Queries ---

  isNodeUnlocked(nodeId: string): boolean {
    return this.unlockedNodeIds.has(nodeId);
  }

  isConnectable(nodeId: string): boolean {
    return this.connectableNodeIds.has(nodeId);
  }

  isOutputAvailable(sourceId: string, outputIndex: number): boolean {
    if (!this.eligibleOutputSourceIds.has(sourceId)) return false;
    const node = this.viewport.nodeMap.get(sourceId);
    if (!node || outputIndex < 0 || outputIndex >= node.ports.outputs.length) return false;
    if (this.activeDrag?.sourceId === sourceId && this.activeDrag.outputIndex === outputIndex) {
      return false;
    }
    if (this.isOutputRetracting(sourceId, outputIndex)) return false;
    return !isOutputPatched(this.activePatches, sourceId, outputIndex);
  }

  getTargetInsertScrub(nodeId: string): number {
    return this.displayedDrag?.hoveredTargetId === nodeId ? this.displayedDrag.scrub : 0;
  }

  getDragTargetDir(drag: DragState, sourcePort: Port): Vec2 {
    const hoveredNode = drag.hoveredTargetId
      ? this.viewport.nodeMap.get(drag.hoveredTargetId)
      : undefined;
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

    this.cancelRetractForOutput(sourceId, outputIndex);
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
    if (event.button !== 0 || this.viewport.isPanning || this.viewport.isPhaseScrolling) return;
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
    if (event.button !== 0 || this.viewport.isPanning || this.viewport.isPhaseScrolling) return;
    this.finishSnapNow();
    if (this.activeDrag) return;
    const patch = this.config.getPatches()[targetId];
    const targetNode = this.viewport.nodeMap.get(targetId);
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
    if (this.activeDrag || this.snapOrigin) return;
    this.viewport.handlePointerDown(event);
  }

  handlePointerMove(event: PointerEvent) {
    if (this.snapOrigin) return;
    if (this.activeDrag) {
      if (!this.viewport.hasCapturedPointer(event.pointerId)) return;
      const world = this.viewport.clientToWorld(event);
      if (world) this.updateDragSnap(world);
      return;
    }
    this.viewport.handlePointerMove(event);
  }

  handlePointerUp(event: PointerEvent) {
    if (this.viewport.finishPhaseGesture(event.pointerId, true)) return;
    if (!this.viewport.hasCapturedPointer(event.pointerId)) return;
    this.viewport.releasePointer();

    if (this.viewport.isPanning) {
      this.viewport.endPan();
    }

    if (!this.activeDrag || this.snapOrigin) return;

    const drag = this.activeDrag;
    const targetId = drag.hoveredTargetId;
    const targetNode = targetId ? this.viewport.nodeMap.get(targetId) : undefined;

    if (targetId && targetNode) {
      if (drag.scrub >= SNAP_COMMIT_THRESHOLD) {
        this.feedback.syncThresholds(targetId, drag.scrub);
        this.connect(drag.sourceId, drag.outputIndex, targetId);
        this.clearDragState();
      } else {
        this.startSnapTween(drag, targetId, targetNode.ports.input.pos);
      }
    } else if (drag.type === 'reconnect' && drag.originalTargetId) {
      this.startRetract(drag);
      this.disconnect(drag.originalTargetId);
      this.clearDragState();
    } else {
      this.startRetract(drag);
      this.clearDragState();
    }
  }

  handlePointerCancel(event: PointerEvent) {
    if (event.type === 'lostpointercapture' && event.target !== this.viewport.containerEl) return;
    if (this.viewport.finishPhaseGesture(event.pointerId, false)) return;
    if (!this.viewport.hasCapturedPointer(event.pointerId)) return;
    this.viewport.releasePointer();

    if (this.viewport.isPanning) {
      this.viewport.endPan();
    }

    if (!this.activeDrag || this.snapOrigin) return;
    if (this.activeDrag.type === 'new') {
      this.startRetract(this.activeDrag);
    }
    this.clearDragState();
  }

  // --- Private helpers ---

  private beginPointerDrag(event: PointerEvent): Vec2 | null {
    event.stopPropagation();
    event.preventDefault();
    this.viewport.cancelPhaseScroll();

    const world = this.viewport.clientToWorld(event);
    if (!world) return null;

    this.viewport.capturePointer(event.pointerId);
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

    for (const node of this.viewport.layoutedNodes) {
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

  private isOutputRetracting(sourceId: string, outputIndex: number): boolean {
    return this.retractingCables.some(
      (r) => r.sourceId === sourceId && r.outputIndex === outputIndex
    );
  }

  private startRetract(drag: DragState) {
    if (prefersReducedMotion()) return;
    const sourcePort = this.viewport.getNode(drag.sourceId)?.ports.outputs[drag.outputIndex];
    if (!sourcePort) return;

    const targetDir = this.getDragTargetDir(drag, sourcePort);
    const initial = computeCableVisuals(sourcePort, drag.to, targetDir, {
      scrub: drag.scrub
    });
    if (!initial.path) return;

    const curveLen = estimateCurveLength(initial.curve);
    const tLen = Math.min(1, curveLen / RETRACT_LENGTH_REF_PX);
    const duration = Math.round(
      RETRACT_MIN_DURATION_MS + tLen * (RETRACT_MAX_DURATION_MS - RETRACT_MIN_DURATION_MS)
    );

    const id = ++this.retractIdSeq;
    const tween = new Tween(0);
    const entry: RetractingCable = {
      id,
      sourceId: drag.sourceId,
      outputIndex: drag.outputIndex,
      startCurve: initial.curve,
      startPose: initial.plugPose,
      tween
    };

    this.cancelRetractForOutput(drag.sourceId, drag.outputIndex);
    this.retractingCables = [...this.retractingCables, entry];

    tween.set(1, { duration }).then(() => {
      this.retractingCables = this.retractingCables.filter((r) => r.id !== id);
    });
  }

  private cancelRetractForOutput(sourceId: string, outputIndex: number) {
    const remaining: RetractingCable[] = [];
    for (const r of this.retractingCables) {
      if (r.sourceId === sourceId && r.outputIndex === outputIndex) {
        r.tween.set(1, { duration: 0 });
      } else {
        remaining.push(r);
      }
    }
    if (remaining.length !== this.retractingCables.length) {
      this.retractingCables = remaining;
    }
  }

  private cancelAllRetracts() {
    for (const r of this.retractingCables) {
      r.tween.set(1, { duration: 0 });
    }
    this.retractingCables = [];
  }
}
