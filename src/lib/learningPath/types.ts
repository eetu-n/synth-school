export interface Vec2 {
  x: number;
  y: number;
}

export type RackAxis = 'x' | 'y';

/** Connection point on a module edge in world coordinates. */
export interface Port {
  pos: Vec2;
  dir: Vec2;
}

export interface NodePorts {
  input: Port;
  outputs: Port[];
}

/** Measured DOM dimensions of a rendered module card, used to align ports with animations. */
export interface NodeMeasurements {
  width: number;
  chassisHeight: number;
  platformBottom: number;
}

export interface ModuleNode {
  id: string;
  title: string;
  description?: string;
  href: string;
  phase: number;
  targets?: string[];
  position?: Vec2;
}

export interface LayoutedModuleNode extends ModuleNode {
  position: Vec2;
  ports: NodePorts;
}

export interface PatchSource {
  sourceId: string;
  outputIndex: number;
}

export type PatchMap = Record<string, PatchSource>;

/** Resolved world-space geometry of a plug (free, dragging, or seated in a jack). */
export interface PlugPose {
  tip: Vec2;
  boot: Vec2;
  dir: Vec2;
  angleDeg: number;
  /**Normalized shaft insertion depth (`0` = outside jack, `1` = fully seated). */
  insertion: number;
  /** Vertical lift factor (`1` = held/free in air, `0` = seated), used to scale shadow offset. */
  lift: number;
}

/** One-shot animation kind triggered when crossing a jack insertion threshold. */
export type PatchBurstKind = 'engage' | 'detent' | 'impact';

/** World-space one-shot particle/ring burst decoupled from pointer scrub progress. */
export interface PatchBurst {
  id: number;
  kind: PatchBurstKind;
  pos: Vec2;
  /** Inward plug angle in degrees (`0` = right, `-90` = up). */
  angleDeg: number;
}
