import type { Port, Vec2 } from './types';
import { JACK_LENGTH } from '$lib/components/modular/TsJack.svelte';
import { PLUG_SHAFT_LENGTH } from '$lib/components/modular/TsPlug.svelte';

export interface SnapResult {
  dist: number;
  scrub: number;
  to: Vec2;
  insertUnlocked: boolean;
}

export interface PortSnapContext {
  isEngaged: boolean;
  wasInsertUnlocked: boolean;
  wasRearBlocked: boolean;
}

export interface PortSnapEvaluation {
  snap: SnapResult | null;
  rearBlocked: boolean;
}

const CONNECTION_SNAP_RADIUS = 45;
const ALIGN_HOLD_RADIUS = 14;

/**
 * Maps normalized jack insertion progress `u` in `[0, 1]` through a detent resistance curve.
 *
 * @param u - Normalized insertion progress in `[0, 1]`.
 * @returns Remapped insertion progress in `[0, 1]`.
 */
export function applyJackDetent(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;

  // C1 piecewise cubic Hermite curve: bore entry -> retention spring resistance -> neck-groove snap-in
  const [u0, u1, y0, y1, m0, m1] =
    u <= 0.35
      ? [0, 0.35, 0, 0.32, 1.1, 0.25]
      : u <= 0.72
        ? [0.35, 0.72, 0.32, 0.42, 0.25, 0.35]
        : [0.72, 1, 0.42, 1, 0.35, 1.2];

  const h = u1 - u0;
  const s = (u - u0) / h;
  const s2 = s * s;
  const s3 = s2 * s;

  return (
    (2 * s3 - 3 * s2 + 1) * y0 +
    (s3 - 2 * s2 + s) * h * m0 +
    (-2 * s3 + 3 * s2) * y1 +
    (s3 - s2) * h * m1
  );
}

/**
 * Evaluates whether a dragged plug should snap to or insert into a given port.
 *
 * @param pointer - Current pointer position in rack coordinates.
 * @param velocity - Current pointer velocity vector.
 * @param port - Candidate target port.
 * @param context - Snap hysteresis and obstruction context.
 * @returns Snap evaluation including capture state and insertion progress.
 */
export function evaluatePortSnap(
  pointer: Vec2,
  velocity: Vec2,
  port: Port,
  context: PortSnapContext
): PortSnapEvaluation {
  const relX = pointer.x - port.pos.x;
  const relY = pointer.y - port.pos.y;

  const outwardDist = relX * port.dir.x + relY * port.dir.y;
  const lateral = relX * -port.dir.y + relY * port.dir.x;
  const clampedOutward = Math.max(-JACK_LENGTH, Math.min(PLUG_SHAFT_LENGTH, outwardDist));

  const dSeg = Math.hypot(outwardDist - clampedOutward, lateral);
  const dEntry = Math.hypot(outwardDist - PLUG_SHAFT_LENGTH, lateral);

  if (dSeg > CONNECTION_SNAP_RADIUS) {
    return { snap: null, rearBlocked: false };
  }

  const inFrontHalf = outwardDist >= PLUG_SHAFT_LENGTH;
  const inwardMove = -(velocity.x * port.dir.x + velocity.y * port.dir.y) > 0.5;
  let rearBlocked = context.wasRearBlocked;

  if (!inFrontHalf) {
    if (!context.wasInsertUnlocked) {
      if (!context.isEngaged) rearBlocked = true;
      return { snap: null, rearBlocked };
    }
  } else {
    if (rearBlocked) {
      if (inwardMove) {
        rearBlocked = false;
      } else {
        return { snap: null, rearBlocked: true };
      }
    }
    if (dEntry > CONNECTION_SNAP_RADIUS) {
      return { snap: null, rearBlocked: false };
    }
  }

  const effectiveDist = inFrontHalf ? dEntry : dSeg;
  const t = Math.max(
    0,
    Math.min(1, (CONNECTION_SNAP_RADIUS - effectiveDist) / (CONNECTION_SNAP_RADIUS - ALIGN_HOLD_RADIUS))
  );
  const align = t * t * (3 - 2 * t);
  const insertUnlocked = context.wasInsertUnlocked || effectiveDist <= ALIGN_HOLD_RADIUS;
  const rawInsert = Math.max(0, Math.min(1, 1 - outwardDist / PLUG_SHAFT_LENGTH));
  const effectiveRawInsert = inFrontHalf || !insertUnlocked ? 0 : rawInsert;
  const detentInsert = applyJackDetent(effectiveRawInsert);

  // Phase 1 (0..0.5): alignment at jack mouth; Phase 2 (0.5..1): directional insertion
  const scrub = 0.5 * align + 0.5 * detentInsert * align * align;
  const alignProgress = Math.min(1, scrub * 2);

  return {
    rearBlocked: false,
    snap: {
      dist: effectiveDist,
      scrub,
      to: {
        x: pointer.x + (port.pos.x - pointer.x) * alignProgress,
        y: pointer.y + (port.pos.y - pointer.y) * alignProgress
      },
      insertUnlocked
    }
  };
}
