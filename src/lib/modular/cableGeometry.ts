import { PLUG_LENGTH, PLUG_SHAFT_LENGTH } from '$lib/components/modular/TsPlug.svelte';
import type { PlugPose, Port, Vec2 } from './types';

export interface CableCurve {
  p0: Vec2;
  cp1: Vec2;
  cp2: Vec2;
  p3: Vec2;
  shadowOffsetX: number;
  shadowOffsetY: number;
  endShadowX: number;
  endShadowY: number;
}

export interface CableVisuals {
  plugPose: PlugPose;
  curve: CableCurve;
  path: string;
  highlightPath: string;
  shadowPath: string;
}

export interface CableVisualOptions {
  scrub?: number;
  slack?: number;
  dynamicOffset?: Vec2;
}

function formatBezierPath(
  p0: Vec2,
  cp1: Vec2,
  cp2: Vec2,
  p3: Vec2,
  startOffset: Vec2 = { x: 0, y: 0 },
  midOffset: Vec2 = { x: 0, y: 0 },
  endOffset: Vec2 = { x: 0, y: 0 }
): string {
  return `M ${(p0.x + startOffset.x).toFixed(1)} ${(p0.y + startOffset.y).toFixed(1)} C ${(cp1.x + midOffset.x).toFixed(1)} ${(cp1.y + midOffset.y).toFixed(1)}, ${(cp2.x + midOffset.x).toFixed(1)} ${(cp2.y + midOffset.y).toFixed(1)}, ${(p3.x + endOffset.x).toFixed(1)} ${(p3.y + endOffset.y).toFixed(1)}`;
}

/**
 * Converts a 2D direction vector to an angle in degrees.
 *
 * @param dir - 2D direction vector.
 * @returns Angle in degrees.
 */
export function dirToAngleDeg(dir: Vec2): number {
  return (Math.atan2(dir.y, dir.x) * 180) / Math.PI;
}

/**
 * Computes the position, orientation, and tip/boot endpoints of a patch plug during insertion.
 *
 * @param sourcePort - Origin port of the cable.
 * @param targetPos - Target plug tip position.
 * @param targetDir - Target port outward direction.
 * @param scrub - Normalized insertion progress in `[0, 1]`.
 * @param slack - Cable slack multiplier.
 * @param offset - Dynamic spring offset.
 * @returns Computed plug pose.
 */
export function computePlugPose(
  sourcePort: Port,
  targetPos: Vec2,
  targetDir: Vec2,
  scrub = 1,
  slack = 1,
  offset: Vec2 = { x: 0, y: 0 }
): PlugPose {
  const s = Math.max(0, Math.min(1, scrub));
  const alignProgress = Math.min(1, s * 2);
  const insertion = Math.max(0, (s - 0.5) * 2);
  const plugLength = PLUG_LENGTH - PLUG_SHAFT_LENGTH * insertion;
  const inwardAngleDeg = (Math.atan2(-targetDir.y, -targetDir.x) * 180) / Math.PI;

  let angleDeg = inwardAngleDeg;

  if (alignProgress < 1) {
    const dx = targetPos.x - sourcePort.pos.x;
    const dy = targetPos.y - sourcePort.pos.y;
    const dist = Math.hypot(dx, dy);

    // Natural arrival tangent from sagged/swaying cable belly to the dragged plug tip
    const reach = Math.min(1, dist / 220);
    const sagMag = (70 + Math.min(dist, 900) * 0.15) * slack;
    const bellyX =
      sourcePort.pos.x +
      (sourcePort.dir.x * 45 - Math.abs(sourcePort.dir.y) * sagMag * 0.35) * reach +
      offset.x * 0.6;
    const bellyY =
      sourcePort.pos.y +
      (sourcePort.dir.y * 35 + sagMag * 0.38) * reach +
      offset.y * 0.6;

    const approachDx = targetPos.x - bellyX;
    const approachDy = targetPos.y - bellyY;
    const freeAngleDeg =
      Math.hypot(approachDx, approachDy) > 1
        ? (Math.atan2(approachDy, approachDx) * 180) / Math.PI
        : dist > 1
          ? (Math.atan2(dy, dx) * 180) / Math.PI
          : inwardAngleDeg;

    let angleDiff = inwardAngleDeg - freeAngleDeg;
    while (angleDiff > 180) angleDiff -= 360;
    while (angleDiff < -180) angleDiff += 360;

    angleDeg = freeAngleDeg + angleDiff * Math.pow(alignProgress, 1.2);
  }

  const rad = (angleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);

  return {
    tip: targetPos,
    boot: {
      x: targetPos.x - plugLength * cosA,
      y: targetPos.y - plugLength * sinA
    },
    dir: { x: -cosA, y: -sinA },
    angleDeg,
    insertion,
    lift: 1 - s
  };
}

/**
 * Solves the cubic Bezier control points for a patch cable between a source port and a plug pose.
 *
 * @param sourcePort - Origin port of the cable.
 * @param plugPose - Computed pose of the target plug.
 * @param slack - Cable slack multiplier.
 * @param offset - Dynamic spring offset.
 * @returns Cubic Bezier curve endpoints and control points.
 */
export function solveCableCurve(
  sourcePort: Port,
  plugPose: PlugPose,
  slack = 1,
  offset: Vec2 = { x: 0, y: 0 }
): CableCurve {
  const p0 = sourcePort.pos;
  const dir0 = sourcePort.dir;
  const p3 = plugPose.boot;
  const dir3 = plugPose.dir;

  const dx = p3.x - p0.x;
  const dy = p3.y - p0.y;
  const dist = Math.hypot(dx, dy);

  const forward = Math.max(0, dx * dir0.x + dy * dir0.y);
  const lead = Math.min(450, Math.max(65, forward * 0.28 + dist * 0.14));
  const sag = (75 + Math.min(dist, 1000) * 0.16) * slack;

  const ry = dist > 0 ? dy / dist : 0;
  const rx = dist > 0 ? Math.abs(dx) / dist : 0;

  // Downward gravity droop (+y), attenuated on upward vertical exits so cables rise cleanly first
  const g1 =
    sag *
    (0.72 + 0.32 * Math.max(0, ry) - 0.25 * Math.max(0, -ry)) *
    (1 - 0.55 * Math.max(0, -dir0.y));
  const g2 =
    sag *
    (0.72 + 0.32 * Math.max(0, -ry) - 0.35 * Math.max(0, ry)) *
    (1 - 0.55 * Math.max(0, -dir3.y));

  // Lateral slack buckling (x) proportional to vertical port alignment
  const vert1 = Math.abs(dir0.y);
  const vert2 = Math.abs(dir3.y);
  const lateralScale = 1 - 0.35 * rx;
  const buckle1 = -vert1 * sag * 0.68 * lateralScale + vert1 * dx * 0.22;
  const buckle2 = -vert2 * sag * 0.68 * lateralScale - vert2 * dx * 0.22;

  const cp1: Vec2 = {
    x: p0.x + dir0.x * lead + buckle1 + offset.x,
    y: p0.y + dir0.y * lead + g1 + offset.y
  };
  const cp2: Vec2 = {
    x: p3.x + dir3.x * lead + buckle2 + offset.x,
    y: p3.y + dir3.y * lead + g2 + offset.y
  };

  return {
    p0,
    cp1,
    cp2,
    p3,
    shadowOffsetX: 10,
    shadowOffsetY: Math.min(42, Math.max(18, sag * 0.16)),
    endShadowX: 3 + 9 * plugPose.lift,
    endShadowY: 5 + 17 * plugPose.lift
  };
}

/**
 * Computes SVG path strings and plug geometry for rendering a patch cable.
 *
 * @param sourcePort - Origin port of the cable.
 * @param targetPos - Target plug tip position.
 * @param targetDir - Target port outward direction.
 * @param options - Optional scrub, slack, and dynamic offset parameters.
 * @returns SVG paths and plug pose for rendering.
 */
export function computeCableVisuals(
  sourcePort: Port,
  targetPos: Vec2,
  targetDir: Vec2,
  options: CableVisualOptions = {}
): CableVisuals {
  const scrub = options.scrub ?? 1;
  const slack = options.slack ?? 1;
  const offset = options.dynamicOffset ?? { x: 0, y: 0 };

  if (
    Number.isNaN(sourcePort.pos.x) ||
    Number.isNaN(sourcePort.pos.y) ||
    Number.isNaN(targetPos.x) ||
    Number.isNaN(targetPos.y)
  ) {
    const zero = { x: 0, y: 0 };
    return {
      plugPose: { tip: zero, boot: zero, dir: { x: 1, y: 0 }, angleDeg: 0, insertion: 0, lift: 1 },
      curve: {
        p0: zero,
        cp1: zero,
        cp2: zero,
        p3: zero,
        shadowOffsetX: 0,
        shadowOffsetY: 0,
        endShadowX: 0,
        endShadowY: 0
      },
      path: '',
      highlightPath: '',
      shadowPath: ''
    };
  }

  const plugPose = computePlugPose(sourcePort, targetPos, targetDir, scrub, slack, offset);
  const curve = solveCableCurve(sourcePort, plugPose, slack, offset);

  const path = formatBezierPath(curve.p0, curve.cp1, curve.cp2, curve.p3);
  const highlightPath = formatBezierPath(
    curve.p0,
    curve.cp1,
    curve.cp2,
    curve.p3,
    { x: -0.8, y: -1.2 },
    { x: -1.2, y: -1.8 },
    { x: -0.8, y: -1.2 }
  );
  const shadowPath = formatBezierPath(
    curve.p0,
    curve.cp1,
    curve.cp2,
    curve.p3,
    { x: 2, y: 3 },
    { x: curve.shadowOffsetX, y: curve.shadowOffsetY },
    { x: curve.endShadowX, y: curve.endShadowY }
  );

  return { plugPose, curve, path, highlightPath, shadowPath };
}

export interface SpringState2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/**
 * Advances a 2D damped spring simulation by one time step.
 *
 * @param state - Current spring position and velocity.
 * @param dtSeconds - Elapsed time step in seconds.
 * @param stiffness - Spring stiffness constant.
 * @param damping - Spring damping factor.
 * @returns Updated spring state.
 */
export function stepSpring2D(
  state: SpringState2D,
  dtSeconds = 1 / 60,
  stiffness = 0.08,
  damping = 0.35
): SpringState2D {
  const h = Math.min(2.0, Math.max(0.1, dtSeconds * 60));
  const vx = state.vx + (-stiffness * state.x - damping * state.vx) * h;
  const vy = state.vy + (-stiffness * state.y - damping * state.vy) * h;
  const x = state.x + vx * h;
  const y = state.y + vy * h;

  if (Math.hypot(x, y) < 0.05 && Math.hypot(vx, vy) < 0.05) {
    return { x: 0, y: 0, vx: 0, vy: 0 };
  }

  return { x, y, vx, vy };
}

/**
 * Drives a `requestAnimationFrame` spring animation for cable endpoint movement.
 */
export class CableSpringAnimation {
  private state: SpringState2D = { x: 0, y: 0, vx: 0, vy: 0 };
  private animFrameId: number | null = null;
  private lastTime: number | null = null;
  private onChange: (offset: Vec2) => void;
  private prevCoords: { x1: number; y1: number; x2: number; y2: number } | null = null;

  constructor(onChange: (offset: Vec2) => void) {
    this.onChange = onChange;
  }

  trackEndpoints(x1: number, y1: number, x2: number, y2: number) {
    if (this.prevCoords !== null) {
      const dx = x1 - this.prevCoords.x1 + (x2 - this.prevCoords.x2);
      const dy = y1 - this.prevCoords.y1 + (y2 - this.prevCoords.y2);
      if (Math.hypot(dx, dy) > 1) {
        const rawIx = -dx * 0.22;
        const rawIy = -dy * 0.22;
        const rawMag = Math.hypot(rawIx, rawIy);
        const clampedMag = Math.min(9, rawMag);
        const scale = rawMag > 0 ? clampedMag / rawMag : 0;
        this.applyImpulse2D(rawIx * scale, rawIy * scale);
      }
    }
    this.prevCoords = { x1, y1, x2, y2 };
  }

  applyImpulse2D(ix: number, iy: number) {
    const vx = this.state.vx + ix;
    const vy = this.state.vy + iy;
    const speed = Math.hypot(vx, vy);
    const maxSpeed = 28;
    const scale = speed > maxSpeed ? maxSpeed / speed : 1;

    this.state = {
      ...this.state,
      vx: vx * scale,
      vy: vy * scale
    };
    this.start();
  }

  private start() {
    if (typeof requestAnimationFrame === 'undefined' || this.animFrameId !== null) return;
    const tick = (now: number) => {
      const dtSeconds = this.lastTime !== null ? (now - this.lastTime) / 1000 : 1 / 60;
      this.lastTime = now;

      if (
        Math.hypot(this.state.x, this.state.y) > 0.05 ||
        Math.hypot(this.state.vx, this.state.vy) > 0.05
      ) {
        this.state = stepSpring2D(this.state, dtSeconds);
        this.onChange({ x: this.state.x, y: this.state.y });
        this.animFrameId = requestAnimationFrame(tick);
      } else {
        this.state = { x: 0, y: 0, vx: 0, vy: 0 };
        this.lastTime = null;
        this.onChange({ x: 0, y: 0 });
        this.animFrameId = null;
      }
    };
    this.animFrameId = requestAnimationFrame(tick);
  }

  destroy() {
    if (typeof cancelAnimationFrame !== 'undefined' && this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    this.lastTime = null;
  }
}
