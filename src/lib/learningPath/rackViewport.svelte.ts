import type { LayoutedModuleNode, ModuleNode, NodeMeasurements, RackAxis, Vec2 } from './types';
import {
  MOBILE_SIBLING_SPACING,
  computeRackLayout,
  type RackLayoutResult,
  type ScrollablePhaseBand
} from './rackLayout';
import type { PendingModuleReveal } from '$lib/curriculum/progress.svelte';
import { prefersReducedMotion } from '$lib/utils/reducedMotion';

const MOBILE_BREAKPOINT_PX = 768;
const MOBILE_BOTTOM_ALIGN_MARGIN_PX = 48;
const MOBILE_CLIMB_DELAY_MS = 180;
const MOBILE_CLIMB_DURATION_MS = 700;
const WHEEL_LINE_DELTA_PX = 20;
const PHASE_DRAG_THRESHOLD_PX = 6;
const PHASE_MOMENTUM_FRICTION = 0.92;
const PHASE_MOMENTUM_MIN_VELOCITY = 0.08;
const PHASE_MOMENTUM_STOP_VELOCITY = 0.02;
const PHASE_MOMENTUM_MAX_AGE_MS = 80;

export interface MobileScrollSyncOptions {
  completedIds: ReadonlySet<string>;
  lastCompletedId: string | null;
  consumeReveal?: () => PendingModuleReveal | null;
}

interface MobileScrollTarget {
  scrollTop: number;
  phase?: number;
  phaseScrollX?: number;
}

interface PhaseGestureState {
  pointerId: number;
  phase: number;
  maxScroll: number;
  startClientX: number;
  startClientY: number;
  startScrollX: number;
  lastClientX: number;
  lastTime: number;
  velocityX: number;
  committed: boolean;
  canFallbackToPan: boolean;
}

/** Manages container measurements, responsive rack layout, per-phase horizontal scrolling on mobile, panning, pointer capture, and scroll sync. */
export class RackViewport {
  containerEl = $state<HTMLElement | null>(null);
  containerWidth = $state(0);
  containerHeight = $state(0);
  isPanning = $state(false);
  isPhaseScrolling = $state(false);

  private measurements = $state<Record<string, NodeMeasurements>>({});
  private measuredAxis = $state<Record<string, RackAxis>>({});
  private phaseScrollX = $state<Record<number, number>>({});
  private getNodes: () => ModuleNode[];
  private panStart = { x: 0, y: 0, scrollLeft: 0, scrollTop: 0 };
  private capturedPointerId: number | null = null;
  private initialMobileSet = false;
  private phaseGesture: PhaseGestureState | null = null;
  private momentumRafId: number | null = null;
  private scrollAnimRafId: number | null = null;
  private scrollAnimDelayTimer: ReturnType<typeof setTimeout> | null = null;
  private scrollReassertRafId: number | null = null;
  private suppressNextClick = false;
  private suppressClickTimer: ReturnType<typeof setTimeout> | null = null;

  isMobile = $derived(this.containerWidth > 0 && this.containerWidth < MOBILE_BREAKPOINT_PX);
  axis = $derived<RackAxis>(this.isMobile ? 'y' : 'x');

  private layout: RackLayoutResult = $derived.by(() =>
    computeRackLayout(
      this.getNodes(),
      this.containerWidth,
      this.containerHeight,
      this.axis,
      this.measurements,
      this.phaseScrollX
    )
  );
  layoutedNodes: LayoutedModuleNode[] = $derived(this.layout.layoutedNodes);
  rackWidth = $derived(this.layout.rackWidth);
  rackHeight = $derived(this.layout.rackHeight);
  scrollablePhases: ScrollablePhaseBand[] = $derived(this.layout.scrollablePhases);
  nodeMap = $derived(new Map(this.layoutedNodes.map((n) => [n.id, n])));
  isReady = $derived.by(
    () =>
      this.containerWidth > 0 &&
      this.containerHeight > 0 &&
      this.getNodes().every((node) => this.measuredAxis[node.id] === this.axis)
  );

  constructor(getNodes: () => ModuleNode[]) {
    this.getNodes = getNodes;
  }

  getNode(nodeId: string): LayoutedModuleNode | undefined {
    return this.nodeMap.get(nodeId);
  }

  hasCapturedPointer(pointerId: number): boolean {
    return this.capturedPointerId === pointerId;
  }

  capturePointer(pointerId: number) {
    this.capturedPointerId = pointerId;
    try {
      this.containerEl?.setPointerCapture?.(pointerId);
    } catch {
      // Ignore synthetic events without an active pointer
    }
  }

  releasePointer() {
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

  clientToWorld(event: { clientX: number; clientY: number }): Vec2 | null {
    if (!this.containerEl) return null;
    const rect = this.containerEl.getBoundingClientRect();
    return {
      x: event.clientX - rect.left + this.containerEl.scrollLeft,
      y: event.clientY - rect.top + this.containerEl.scrollTop
    };
  }

  handlePointerDown(event: PointerEvent) {
    this.cancelScrollAnimation();
    this.stopPhaseMomentum();
    if (event.button !== 0 || !this.containerEl) return;

    if (this.axis === 'y') {
      const world = this.clientToWorld(event);
      const band = world ? this.findScrollablePhaseAt(world.y) : null;
      if (band) {
        if (this.suppressClickTimer !== null) {
          clearTimeout(this.suppressClickTimer);
          this.suppressClickTimer = null;
        }
        this.suppressNextClick = false;
        const scrollX = this.getPhaseScrollX(band.phase);
        this.phaseGesture = {
          pointerId: event.pointerId,
          phase: band.phase,
          maxScroll: band.maxScroll,
          startClientX: event.clientX,
          startClientY: event.clientY,
          startScrollX: scrollX,
          lastClientX: event.clientX,
          lastTime: performance.now(),
          velocityX: 0,
          committed: false,
          canFallbackToPan: this.isPanTarget(event)
        };
        return;
      }
    }

    this.startPan(event);
  }

  handlePointerMove(event: PointerEvent) {
    if (this.phaseGesture && this.phaseGesture.pointerId === event.pointerId) {
      const g = this.phaseGesture;
      if (!g.committed) {
        const dx = event.clientX - g.startClientX;
        const dy = event.clientY - g.startClientY;
        if (Math.hypot(dx, dy) < PHASE_DRAG_THRESHOLD_PX) return;

        if (Math.abs(dx) > Math.abs(dy)) {
          g.committed = true;
          this.isPhaseScrolling = true;
          g.startClientX = event.clientX;
          g.startScrollX = this.getPhaseScrollX(g.phase);
          g.lastClientX = event.clientX;
          g.lastTime = performance.now();
          this.capturePointer(event.pointerId);
          this.suppressNextClick = true;
        } else {
          this.phaseGesture = null;
          if (g.canFallbackToPan && this.containerEl) {
            this.isPanning = true;
            this.panStart = {
              x: g.startClientX,
              y: g.startClientY,
              scrollLeft: this.containerEl.scrollLeft,
              scrollTop: this.containerEl.scrollTop
            };
            this.capturePointer(event.pointerId);
            this.updatePan(event);
          }
          return;
        }
      }

      const now = performance.now();
      const dt = now - g.lastTime;
      if (dt > 0) {
        const instV = -(event.clientX - g.lastClientX) / dt;
        g.velocityX = g.velocityX * 0.4 + instV * 0.6;
        g.lastClientX = event.clientX;
        g.lastTime = now;
      }
      this.setPhaseScrollX(g.phase, g.startScrollX - (event.clientX - g.startClientX), g.maxScroll);
      return;
    }

    if (this.isPanning && this.hasCapturedPointer(event.pointerId)) {
      this.updatePan(event);
    }
  }

  finishPhaseGesture(pointerId: number, allowMomentum: boolean): boolean {
    if (!this.phaseGesture || this.phaseGesture.pointerId !== pointerId) return false;
    const g = this.phaseGesture;
    this.phaseGesture = null;
    this.isPhaseScrolling = false;

    if (g.committed) {
      this.releasePointer();
      this.scheduleClickSuppressionClear();
      if (
        allowMomentum &&
        !prefersReducedMotion() &&
        performance.now() - g.lastTime < PHASE_MOMENTUM_MAX_AGE_MS &&
        Math.abs(g.velocityX) > PHASE_MOMENTUM_MIN_VELOCITY
      ) {
        this.startPhaseMomentum(g.phase, g.velocityX, g.maxScroll);
      }
    }
    return true;
  }

  cancelPhaseScroll() {
    this.cancelScrollAnimation();
    this.stopPhaseMomentum();
    this.phaseGesture = null;
    this.isPhaseScrolling = false;
  }

  handleClickCapture(event: MouseEvent) {
    if (!this.suppressNextClick) return;
    this.suppressNextClick = false;
    event.preventDefault();
    event.stopPropagation();
  }

  startPan(event: PointerEvent): boolean {
    this.cancelScrollAnimation();
    if (!this.isPanTarget(event) || !this.containerEl) return false;
    this.isPanning = true;
    this.panStart = {
      x: event.clientX,
      y: event.clientY,
      scrollLeft: this.containerEl.scrollLeft,
      scrollTop: this.containerEl.scrollTop
    };
    this.capturePointer(event.pointerId);
    return true;
  }

  updatePan(event: PointerEvent) {
    if (!this.containerEl) return;
    if (this.axis === 'y') {
      this.containerEl.scrollTop = this.panStart.scrollTop - (event.clientY - this.panStart.y);
    } else {
      this.containerEl.scrollLeft = this.panStart.scrollLeft - (event.clientX - this.panStart.x);
    }
  }

  endPan() {
    this.isPanning = false;
  }

  handleWheel(event: WheelEvent) {
    this.cancelScrollAnimation();
    if (!this.containerEl) return;
    if (this.axis === 'x') {
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        const delta = event.deltaMode === 1 ? event.deltaY * WHEEL_LINE_DELTA_PX : event.deltaY;
        if (delta !== 0) {
          this.containerEl.scrollLeft += delta;
          event.preventDefault();
        }
      }
      return;
    }

    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      const world = this.clientToWorld(event);
      const band = world ? this.findScrollablePhaseAt(world.y) : null;
      if (!band) return;
      const delta = event.deltaMode === 1 ? event.deltaX * WHEEL_LINE_DELTA_PX : event.deltaX;
      if (delta !== 0) {
        this.stopPhaseMomentum();
        this.setPhaseScrollX(band.phase, this.getPhaseScrollX(band.phase) + delta, band.maxScroll);
        event.preventDefault();
      }
    }
  }

  updateMeasurements(id: string, next: NodeMeasurements) {
    if (this.measuredAxis[id] !== this.axis) {
      this.measuredAxis[id] = this.axis;
    }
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

  cancelScrollAnimation() {
    if (this.scrollAnimDelayTimer !== null) {
      clearTimeout(this.scrollAnimDelayTimer);
      this.scrollAnimDelayTimer = null;
    }
    if (typeof cancelAnimationFrame !== 'undefined') {
      if (this.scrollAnimRafId !== null) {
        cancelAnimationFrame(this.scrollAnimRafId);
        this.scrollAnimRafId = null;
      }
      if (this.scrollReassertRafId !== null) {
        cancelAnimationFrame(this.scrollReassertRafId);
        this.scrollReassertRafId = null;
      }
    } else {
      this.scrollAnimRafId = null;
      this.scrollReassertRafId = null;
    }
  }

  resetMobileScroll(consumeReveal?: () => PendingModuleReveal | null) {
    this.initialMobileSet = false;
    this.cancelPhaseScroll();
    consumeReveal?.();
  }

  syncMobileScroll(options: MobileScrollSyncOptions) {
    if (this.axis !== 'y') {
      this.resetMobileScroll(this.isReady ? options.consumeReveal : undefined);
      return;
    }
    if (
      !this.containerEl ||
      !this.isReady ||
      this.rackWidth <= 0 ||
      this.rackHeight <= 0 ||
      this.initialMobileSet
    ) {
      return;
    }

    this.initialMobileSet = true;
    const reveal = options.consumeReveal?.() ?? null;

    if (reveal && this.nodeMap.has(reveal.toModuleId)) {
      const toTarget = this.computeMobileNodeScroll(reveal.toModuleId);
      const fromNodeId =
        reveal.fromModuleId && this.nodeMap.has(reveal.fromModuleId)
          ? reveal.fromModuleId
          : this.resolveLowestPhaseNodeId();
      const fromTarget = fromNodeId ? this.computeMobileNodeScroll(fromNodeId) : null;

      if (toTarget && fromTarget) {
        this.animateMobileScroll(fromTarget, toTarget, MOBILE_CLIMB_DELAY_MS);
        return;
      }
      if (toTarget) {
        this.applyMobileScrollTarget(toTarget);
        this.reassertMobileScroll(toTarget);
        return;
      }
    }

    const focusId = this.resolveMobileFocusNodeId(options.completedIds, options.lastCompletedId);
    const target = focusId ? this.computeMobileNodeScroll(focusId) : null;
    if (target) {
      this.applyMobileScrollTarget(target);
      this.reassertMobileScroll(target);
    } else {
      this.containerEl.scrollTop = this.containerEl.scrollHeight;
      this.containerEl.scrollLeft = 0;
    }
  }

  destroy() {
    this.cancelScrollAnimation();
    this.stopPhaseMomentum();
    if (this.suppressClickTimer !== null) {
      clearTimeout(this.suppressClickTimer);
      this.suppressClickTimer = null;
    }
    this.phaseGesture = null;
    this.isPhaseScrolling = false;
    this.releasePointer();
    this.isPanning = false;
  }

  private resolveLowestPhaseNodeId(): string | null {
    let bestId: string | null = null;
    let bestPhase = Infinity;
    for (const node of this.getNodes()) {
      if (node.phase < bestPhase && this.nodeMap.has(node.id)) {
        bestPhase = node.phase;
        bestId = node.id;
      }
    }
    return bestId;
  }

  private resolveMobileFocusNodeId(
    completedIds: ReadonlySet<string>,
    lastCompletedId: string | null
  ): string | null {
    if (lastCompletedId && completedIds.has(lastCompletedId) && this.nodeMap.has(lastCompletedId)) {
      return lastCompletedId;
    }
    let bestId: string | null = null;
    let bestPhase = -Infinity;
    for (const node of this.getNodes()) {
      if (completedIds.has(node.id) && this.nodeMap.has(node.id) && node.phase >= bestPhase) {
        bestPhase = node.phase;
        bestId = node.id;
      }
    }
    return bestId ?? this.resolveLowestPhaseNodeId();
  }

  private computeMobileNodeScroll(nodeId: string): MobileScrollTarget | null {
    const node = this.nodeMap.get(nodeId);
    if (!node) return null;

    const cardBottom = node.position.y + (this.measurements[nodeId]?.platformBottom ?? 160);
    const maxScrollTop = Math.max(0, this.rackHeight - this.containerHeight);
    const scrollTop = Math.max(
      0,
      Math.min(maxScrollTop, cardBottom + MOBILE_BOTTOM_ALIGN_MARGIN_PX - this.containerHeight)
    );

    const band = this.scrollablePhases.find((b) => b.phase === node.phase);
    if (!band) {
      return { scrollTop };
    }

    const siblings = this.getNodes().filter((n) => n.phase === node.phase);
    const nodeIndex = siblings.findIndex((n) => n.id === nodeId);
    const phaseScrollX =
      nodeIndex >= 0 ? Math.max(0, Math.min(band.maxScroll, nodeIndex * MOBILE_SIBLING_SPACING)) : 0;
    return { scrollTop, phase: node.phase, phaseScrollX };
  }

  private applyMobileScrollTarget(target: MobileScrollTarget) {
    if (!this.containerEl) return;
    this.containerEl.scrollTop = target.scrollTop;
    this.containerEl.scrollLeft = 0;

    if (target.phase !== undefined && target.phaseScrollX !== undefined) {
      const band = this.scrollablePhases.find((b) => b.phase === target.phase);
      if (band) {
        this.setPhaseScrollX(target.phase, target.phaseScrollX, band.maxScroll);
      }
    }
  }

  private reassertMobileScroll(target: MobileScrollTarget) {
    if (typeof requestAnimationFrame === 'undefined' || !this.containerEl) return;
    if (this.scrollReassertRafId !== null) {
      cancelAnimationFrame(this.scrollReassertRafId);
    }
    this.scrollReassertRafId = requestAnimationFrame(() => {
      this.scrollReassertRafId = null;
      if (!this.containerEl || this.axis !== 'y') return;
      if (Math.abs(this.containerEl.scrollTop - target.scrollTop) > 1) {
        this.containerEl.scrollTop = target.scrollTop;
      }
      this.containerEl.scrollLeft = 0;
    });
  }

  private animateMobileScroll(
    from: MobileScrollTarget,
    to: MobileScrollTarget,
    delayMs: number
  ) {
    this.cancelScrollAnimation();
    if (prefersReducedMotion() || typeof requestAnimationFrame === 'undefined') {
      this.applyMobileScrollTarget(to);
      this.reassertMobileScroll(to);
      return;
    }

    const dy = to.scrollTop - from.scrollTop;
    const targetBand =
      to.phase !== undefined ? this.scrollablePhases.find((b) => b.phase === to.phase) : undefined;
    const startPhaseX =
      from.phase === to.phase && from.phaseScrollX !== undefined
        ? from.phaseScrollX
        : to.phase !== undefined
          ? this.getPhaseScrollX(to.phase)
          : 0;
    const endPhaseX = to.phaseScrollX ?? startPhaseX;
    const dx = targetBand ? endPhaseX - startPhaseX : 0;

    if (Math.abs(dy) <= 1 && Math.abs(dx) <= 1) {
      this.applyMobileScrollTarget(to);
      this.reassertMobileScroll(to);
      return;
    }

    this.applyMobileScrollTarget(from);
    this.reassertMobileScroll(from);

    this.scrollAnimDelayTimer = setTimeout(() => {
      this.scrollAnimDelayTimer = null;
      if (!this.containerEl || this.axis !== 'y') return;

      if (this.scrollReassertRafId !== null) {
        cancelAnimationFrame(this.scrollReassertRafId);
        this.scrollReassertRafId = null;
      }

      const animStartY = this.containerEl.scrollTop;
      const animStartPhaseX = to.phase !== undefined ? this.getPhaseScrollX(to.phase) : startPhaseX;
      const startTime = performance.now();

      const step = (now: number) => {
        if (!this.containerEl || this.axis !== 'y') {
          this.scrollAnimRafId = null;
          return;
        }
        const t = Math.min(1, (now - startTime) / MOBILE_CLIMB_DURATION_MS);
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

        this.containerEl.scrollTop = animStartY + (to.scrollTop - animStartY) * ease;
        this.containerEl.scrollLeft = 0;

        if (targetBand && to.phase !== undefined) {
          this.setPhaseScrollX(
            to.phase,
            animStartPhaseX + (endPhaseX - animStartPhaseX) * ease,
            targetBand.maxScroll
          );
        }

        if (t < 1) {
          this.scrollAnimRafId = requestAnimationFrame(step);
        } else {
          this.scrollAnimRafId = null;
        }
      };

      this.scrollAnimRafId = requestAnimationFrame(step);
    }, delayMs);
  }

  private isPanTarget(event: PointerEvent): boolean {
    if (event.pointerType === 'touch' || event.button !== 0 || !this.containerEl) return false;
    const target = event.target as Element | null;
    return Boolean(
      target?.closest('[data-pan-target]') &&
        !target.closest('[data-module-node], a, button, [role="button"]')
    );
  }

  private findScrollablePhaseAt(worldY: number): ScrollablePhaseBand | null {
    for (const band of this.scrollablePhases) {
      if (worldY >= band.top && worldY <= band.bottom) {
        return band;
      }
    }
    return null;
  }

  private getPhaseScrollX(phase: number): number {
    return this.phaseScrollX[phase] ?? 0;
  }

  private setPhaseScrollX(phase: number, value: number, maxScroll: number) {
    const clamped = Math.max(0, Math.min(maxScroll, value));
    if (this.getPhaseScrollX(phase) === clamped) return;
    this.phaseScrollX = { ...this.phaseScrollX, [phase]: clamped };
  }

  private stopPhaseMomentum() {
    if (typeof cancelAnimationFrame !== 'undefined' && this.momentumRafId !== null) {
      cancelAnimationFrame(this.momentumRafId);
      this.momentumRafId = null;
    }
  }

  private startPhaseMomentum(phase: number, initialVelocity: number, maxScroll: number) {
    if (typeof requestAnimationFrame === 'undefined') return;
    this.stopPhaseMomentum();
    let velocity = initialVelocity;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(32, Math.max(1, now - lastTime));
      lastTime = now;
      velocity *= Math.pow(PHASE_MOMENTUM_FRICTION, dt / 16);

      const next = this.getPhaseScrollX(phase) + velocity * dt;
      this.setPhaseScrollX(phase, next, maxScroll);

      if (next <= 0 || next >= maxScroll || Math.abs(velocity) < PHASE_MOMENTUM_STOP_VELOCITY) {
        this.momentumRafId = null;
        return;
      }
      this.momentumRafId = requestAnimationFrame(step);
    };

    this.momentumRafId = requestAnimationFrame(step);
  }

  private scheduleClickSuppressionClear() {
    if (this.suppressClickTimer !== null) {
      clearTimeout(this.suppressClickTimer);
    }
    this.suppressClickTimer = setTimeout(() => {
      this.suppressNextClick = false;
      this.suppressClickTimer = null;
    }, 0);
  }
}
