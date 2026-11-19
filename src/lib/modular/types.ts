export interface Vec2 {
  x: number;
  y: number;
}

export type XYPosition = Vec2;

export type RackAxis = 'x' | 'y';

export interface Port {
  pos: Vec2;
  dir: Vec2;
  angleDeg: number;
}

export interface NodePorts {
  input: Port;
  output: Port;
}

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
  phase?: number;
  targets?: string[];
  outputs?: number;
  position?: Vec2;
}

export interface LayoutedModuleNode extends ModuleNode {
  position: Vec2;
  ports: NodePorts;
}

/** Map of settled connections keyed by input node ID (`targetId -> sourceId`). */
export type PatchMap = Record<string, string>;

export interface PlugPose {
  tip: Vec2;
  boot: Vec2;
  dir: Vec2;
  angleDeg: number;
  insertion: number;
  lift: number;
}
