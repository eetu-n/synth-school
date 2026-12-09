import type { LayoutedModuleNode, ModuleNode, NodeMeasurements, RackAxis, Vec2 } from './types';
import { computeRackLayout, type RackLayoutResult } from './rackLayout';

const MOBILE_BREAKPOINT_PX = 768;
const WHEEL_LINE_DELTA_PX = 20;

/** Manages container measurements, responsive rack layout, panning, pointer capture, and scroll sync. */
export class RackViewport {
  containerEl = $state<HTMLElement | null>(null);
  containerWidth = $state(0);
  containerHeight = $state(0);
  isPanning = $state(false);

  private measurements = $state<Record<string, NodeMeasurements>>({});
  private measuredAxis = $state<Record<string, RackAxis>>({});
  private getNodes: () => ModuleNode[];
  private panStart = { x: 0, y: 0, scrollLeft: 0, scrollTop: 0 };
  private capturedPointerId: number | null = null;
  private initialMobileSet = false;

  isMobile = $derived(this.containerWidth > 0 && this.containerWidth < MOBILE_BREAKPOINT_PX);
  axis = $derived<RackAxis>(this.isMobile ? 'y' : 'x');

  private layout: RackLayoutResult = $derived.by(() =>
    computeRackLayout(
      this.getNodes(),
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

  clientToWorld(event: PointerEvent): Vec2 | null {
    if (!this.containerEl) return null;
    const rect = this.containerEl.getBoundingClientRect();
    return {
      x: event.clientX - rect.left + this.containerEl.scrollLeft,
      y: event.clientY - rect.top + this.containerEl.scrollTop
    };
  }

  startPan(event: PointerEvent): boolean {
    if (event.pointerType === 'touch' || event.button !== 0 || !this.containerEl) return false;
    const target = event.target as Element | null;
    if (
      !target?.closest('[data-pan-target]') ||
      target.closest('[data-module-node], a, button, [role="button"]')
    ) {
      return false;
    }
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
    this.containerEl.scrollLeft = this.panStart.scrollLeft - (event.clientX - this.panStart.x);
    if (this.axis === 'y') {
      this.containerEl.scrollTop = this.panStart.scrollTop - (event.clientY - this.panStart.y);
    }
  }

  endPan() {
    this.isPanning = false;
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

  syncMobileScroll() {
    if (this.axis !== 'y') {
      this.initialMobileSet = false;
      return;
    }
    if (
      this.containerEl &&
      this.containerWidth > 0 &&
      this.containerHeight > 0 &&
      this.rackWidth > 0 &&
      this.rackHeight > 0 &&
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

  destroy() {
    this.releasePointer();
    this.isPanning = false;
  }
}
