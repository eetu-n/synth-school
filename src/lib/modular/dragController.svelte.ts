import { Tween } from 'svelte/motion';
import { cubicOut } from 'svelte/easing';
import type {
  LayoutedModuleNode,
  ModuleNode,
  NodeMeasurements,
  PatchMap,
  RackAxis,
  Vec2
} from './types';
import { computeRackLayout, type RackLayoutResult } from './rackLayout';
import {
  canConnect,
  computeUnlockedNodes
} from './patchGraph';
import { evaluatePortSnap, type SnapResult } from './plugInsertion';

export interface DragState {
  type: 'new' | 'reconnect';
  sourceId: string;
  outputIndex: number;
  originalTargetId?: string;
  to: Vec2;
  hoveredTargetId: string | null;
  scrub: number;
  insertUnlocked: boolean;
}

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
  onPatchesChange: (patches: PatchMap) => void;
}

export class ModularDragController {
  containerEl = $state<HTMLElement | null>(null);
  containerWidth = $state(0);
  containerHeight = $state(0);
  isPanning = $state(false);
  activeDrag = $state<DragState | null>(null);

  isMobile: boolean;
  axis: RackAxis;
  layoutedNodes: LayoutedModuleNode[];
  rackWidth: number;
  rackHeight: number;
  nodeMap: Map<string, LayoutedModuleNode>;
  activePatches: PatchMap;
  effectivePatches: PatchMap;
  unlockedNodeIds: Set<string>;
  connectableNodeIds: Set<string>;
  displayedDrag: DragState | null;

  private config: RackControllerConfig;
  private measurements = $state<Record<string, NodeMeasurements>>({});
  private layout: RackLayoutResult;
  private snapOrigin = $state<SnapOrigin | null>(null);
  private snapTween = new Tween(0);
  private snapToken = 0;
  private destroyed = false;
  private rearBlockedTargets = new Set<string>();
  private lastWorldPos: Vec2 | null = null;
  private capturedPointerId: number | null = null;
  private panStart = { x: 0, y: 0, scrollLeft: 0, scrollTop: 0 };
  private initialMobileSet = false;

  constructor(config: RackControllerConfig) {
    this.config = config;

    this.isMobile = $derived(
      this.containerWidth > 0
        ? this.containerWidth < 768
        : typeof window !== 'undefined'
          ? window.innerWidth < 768
          : false
    );
    this.axis = $derived<RackAxis>(this.isMobile ? 'y' : 'x');

    this.layout = $derived(
      computeRackLayout(
        this.config.getNodes(),
        this.containerWidth,
        this.containerHeight,
        this.axis,
        this.measurements
      )
    );
    this.layoutedNodes = $derived(this.layout.layoutedNodes);
    this.rackWidth = $derived(this.layout.rackWidth);
    this.rackHeight = $derived(this.layout.rackHeight);
    this.nodeMap = $derived(new Map(this.layoutedNodes.map((n) => [n.id, n])));

    this.displayedDrag = $derived.by(() => {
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

    this.activePatches = $derived.by(() => {
      const patches = this.config.getPatches();
      const drag = this.activeDrag;
      if (drag?.type === 'reconnect' && drag.originalTargetId && Object.hasOwn(patches, drag.originalTargetId)) {
        const next = { ...patches };
        delete next[drag.originalTargetId];
        return next;
      }
      return patches;
    });

    this.effectivePatches = $derived.by(() => {
      const drag = this.displayedDrag;
      if (
        drag?.type === 'reconnect' &&
        drag.originalTargetId &&
        drag.hoveredTargetId === drag.originalTargetId &&
        drag.scrub > 0.5
      ) {
        return {
          ...this.activePatches,
          [drag.originalTargetId]: { sourceId: drag.sourceId, outputIndex: drag.outputIndex }
        };
      }
      return this.activePatches;
    });

    this.unlockedNodeIds = $derived(
      computeUnlockedNodes(this.config.getNodes(), this.effectivePatches)
    );

    this.connectableNodeIds = $derived.by(() => {
      const nodes = this.config.getNodes();
      const dragSourceId = this.activeDrag?.sourceId ?? null;
      if (dragSourceId) {
        return new Set(
          nodes
            .filter((n) => canConnect(nodes, this.activePatches, dragSourceId, n.id))
            .map((n) => n.id)
        );
      }

      return new Set(
        nodes
          .filter(
            (n) =>
              !this.unlockedNodeIds.has(n.id) &&
              nodes.some(
                (src) =>
                  this.unlockedNodeIds.has(src.id) &&
                  canConnect(nodes, this.activePatches, src.id, n.id)
              )
          )
          .map((n) => n.id)
      );
    });
  }

  destroy() {
    this.destroyed = true;
    this.cancelSnap();
    this.releasePointer();
  }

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
    if (!this.unlockedNodeIds.has(sourceId)) return false;
    const node = this.nodeMap.get(sourceId);
    if (!node || outputIndex < 0 || outputIndex >= node.ports.outputs.length) return false;
    if (this.activeDrag?.sourceId === sourceId && this.activeDrag.outputIndex === outputIndex) {
      return false;
    }
    return !Object.values(this.activePatches).some(
      (p) => p.sourceId === sourceId && p.outputIndex === outputIndex
    );
  }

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

  syncMobileScroll() {
    const axis = this.axis;
    const h = this.containerHeight;
    void this.rackHeight;

    if (axis !== 'y') {
      this.initialMobileSet = false;
      return;
    }
    if (this.containerEl && h > 0 && !this.initialMobileSet) {
      this.containerEl.scrollTop = this.containerEl.scrollHeight;
      this.initialMobileSet = true;
    }
  }

  connect(sourceId: string, outputIndex: number, targetId: string): boolean {
    const nodes = this.config.getNodes();
    if (!canConnect(nodes, this.activePatches, sourceId, targetId)) return false;

    const sourceNode = nodes.find((n) => n.id === sourceId);
    if (!sourceNode || outputIndex < 0 || outputIndex >= (sourceNode.targets?.length ?? 0)) {
      return false;
    }
    if (
      Object.values(this.activePatches).some(
        (p) => p.sourceId === sourceId && p.outputIndex === outputIndex
      )
    ) {
      return false;
    }

    this.config.onPatchesChange({
      ...this.activePatches,
      [targetId]: { sourceId, outputIndex }
    });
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
    const nodes = this.config.getNodes();
    const sourceNode = nodes.find((n) => n.id === sourceId);
    const preferredTargetId = sourceNode?.targets?.[outputIndex];
    if (preferredTargetId && canConnect(nodes, this.activePatches, sourceId, preferredTargetId)) {
      return this.connect(sourceId, outputIndex, preferredTargetId);
    }
    for (const node of nodes) {
      if (canConnect(nodes, this.activePatches, sourceId, node.id)) {
        return this.connect(sourceId, outputIndex, node.id);
      }
    }
    return false;
  }

  startNewDrag(sourceId: string, outputIndex: number, event: PointerEvent) {
    this.finishSnapNow();
    if (!this.isOutputAvailable(sourceId, outputIndex)) return;

    event.stopPropagation();
    event.preventDefault();

    const to = this.clientToWorld(event);
    if (!to) return;

    this.capturePointer(event.pointerId);
    this.rearBlockedTargets.clear();
    this.lastWorldPos = to;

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
    this.finishSnapNow();
    const patch = this.config.getPatches()[targetId];
    const targetNode = this.nodeMap.get(targetId);
    if (!patch || !targetNode) return;

    event.stopPropagation();
    event.preventDefault();

    const world = this.clientToWorld(event);
    if (!world) return;

    this.capturePointer(event.pointerId);
    this.rearBlockedTargets.clear();
    this.lastWorldPos = world;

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
    if (!this.containerEl || this.snapOrigin) return;

    if (this.activeDrag) {
      const world = this.clientToWorld(event);
      if (!world) return;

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
    } else if (this.isPanning) {
      if (this.axis === 'x') {
        this.containerEl.scrollLeft =
          this.panStart.scrollLeft - (event.clientX - this.panStart.x);
      } else {
        this.containerEl.scrollTop =
          this.panStart.scrollTop - (event.clientY - this.panStart.y);
      }
    }
  }

  handlePointerUp() {
    this.releasePointer();

    if (this.isPanning) {
      this.isPanning = false;
    }

    if (!this.activeDrag || this.snapOrigin) return;

    const drag = this.activeDrag;
    const targetId = drag.hoveredTargetId;
    const targetNode = targetId ? this.nodeMap.get(targetId) : undefined;

    if (targetId && targetNode) {
      const targetPos = targetNode.ports.input.pos;
      if (drag.scrub >= 0.98) {
        this.connect(drag.sourceId, drag.outputIndex, targetId);
        this.clearDragState();
      } else {
        const duration = Math.min(180, Math.max(90, (1 - drag.scrub) * 180));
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
        this.snapTween.set(1, { duration, easing: cubicOut }).then(() => {
          if (this.snapToken !== token || this.destroyed) return;
          this.snapOrigin = null;
          this.connect(origin.sourceId, origin.outputIndex, origin.targetId);
          this.clearDragState();
        });
      }
    } else if (drag.type === 'reconnect' && drag.originalTargetId) {
      this.disconnect(drag.originalTargetId);
      this.clearDragState();
    } else {
      this.clearDragState();
    }
  }

  handleWheel(event: WheelEvent) {
    if (!this.containerEl || this.axis !== 'x') return;
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      const delta = event.deltaMode === 1 ? event.deltaY * 20 : event.deltaY;
      if (delta !== 0) {
        this.containerEl.scrollLeft += delta;
        event.preventDefault();
      }
    }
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
    try {
      if (this.containerEl?.hasPointerCapture?.(this.capturedPointerId)) {
        this.containerEl.releasePointerCapture(this.capturedPointerId);
      }
    } catch {
      // Ignore if capture was already released
    }
    this.capturedPointerId = null;
  }

  private clearDragState() {
    this.activeDrag = null;
    this.rearBlockedTargets.clear();
    this.lastWorldPos = null;
  }

  private cancelSnap() {
    this.snapToken++;
    this.snapOrigin = null;
    this.snapTween.set(0, { duration: 0 });
  }

  private finishSnapNow() {
    if (!this.snapOrigin) return;
    const origin = this.snapOrigin;
    this.cancelSnap();
    this.connect(origin.sourceId, origin.outputIndex, origin.targetId);
    this.clearDragState();
  }
}
