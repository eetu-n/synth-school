import { dirToAngleDeg } from '../cableGeometry';
import type { PatchBurst, PatchBurstKind, Port } from '../types';
import { prefersReducedMotion } from '$lib/utils/reducedMotion';

const ENGAGE_TRIGGER_SCRUB = 0.5;
const ENGAGE_RESET_SCRUB = 0.38;
const DETENT_TRIGGER_SCRUB = 0.72;
const DETENT_RESET_SCRUB = 0.6;
const IMPACT_TRIGGER_SCRUB = 0.98;
const IMPACT_RESET_SCRUB = 0.85;

const BURST_TTL_MS: Record<PatchBurstKind, number> = {
  engage: 560,
  detent: 640,
  impact: 1500
};

interface ThresholdLatch {
  targetId: string;
  engage: boolean;
  detent: boolean;
  impact: boolean;
}

/** One-shot burst and chassis-kick state, triggered by insertion scrub thresholds and patch commits. */
export class InsertionFeedback {
  activeBursts = $state<PatchBurst[]>([]);

  private commitSeqs = $state<Record<string, number>>({});
  private kickSeqs = $state<Record<string, number>>({});
  private commitCounter = 0;
  private kickCounter = 0;
  private burstCounter = 0;
  private burstTimers = new Map<number, ReturnType<typeof setTimeout>>();
  private latch: ThresholdLatch | null = null;
  private getInputPort: (targetId: string) => Port | undefined;

  constructor(getInputPort: (targetId: string) => Port | undefined) {
    this.getInputPort = getInputPort;
  }

  getCommitSeq(targetId: string): number {
    return this.commitSeqs[targetId] ?? 0;
  }

  getKickSeq(nodeId: string): number {
    return this.kickSeqs[nodeId] ?? 0;
  }

  /** Evaluates scrub hysteresis thresholds; only the highest threshold crossed in one call spawns a burst. */
  syncThresholds(targetId: string | null, scrub: number) {
    if (!targetId) {
      this.latch = null;
      return;
    }

    if (!this.latch || this.latch.targetId !== targetId) {
      this.latch = { targetId, engage: false, detent: false, impact: false };
    }

    const latch = this.latch;
    let crossed: PatchBurstKind | null = null;

    if (!latch.engage && scrub >= ENGAGE_TRIGGER_SCRUB) {
      latch.engage = true;
      crossed = 'engage';
    } else if (latch.engage && scrub < ENGAGE_RESET_SCRUB) {
      latch.engage = false;
    }

    if (!latch.detent && scrub >= DETENT_TRIGGER_SCRUB) {
      latch.detent = true;
      crossed = 'detent';
    } else if (latch.detent && scrub < DETENT_RESET_SCRUB) {
      latch.detent = false;
    }

    if (!latch.impact && scrub >= IMPACT_TRIGGER_SCRUB) {
      latch.impact = true;
      crossed = 'impact';
    } else if (latch.impact && scrub < IMPACT_RESET_SCRUB) {
      latch.impact = false;
    }

    if (!crossed) return;
    this.spawnBurst(crossed, targetId);
    if (crossed === 'impact') this.triggerKick(targetId);
  }

  /** Marks thresholds already passed so a drag that starts seated doesn't fire them. */
  seedLatch(targetId: string | null, scrub: number) {
    this.latch =
      targetId === null
        ? null
        : {
            targetId,
            engage: scrub >= ENGAGE_TRIGGER_SCRUB,
            detent: scrub >= DETENT_TRIGGER_SCRUB,
            impact: scrub >= IMPACT_TRIGGER_SCRUB
          };
  }

  resetLatch() {
    this.latch = null;
  }

  /** Records a committed patch; skips the impact burst if the scrub already fired it. */
  commit(targetId: string) {
    this.commitCounter += 1;
    this.commitSeqs = { ...this.commitSeqs, [targetId]: this.commitCounter };
    if (!(this.latch?.targetId === targetId && this.latch.impact)) {
      this.spawnBurst('impact', targetId);
      this.triggerKick(targetId);
    }
  }

  destroy() {
    for (const timer of this.burstTimers.values()) {
      clearTimeout(timer);
    }
    this.burstTimers.clear();
    this.activeBursts = [];
  }

  private spawnBurst(kind: PatchBurstKind, targetId: string) {
    if (prefersReducedMotion()) return;
    const port = this.getInputPort(targetId);
    if (!port) return;

    const id = ++this.burstCounter;
    const burst: PatchBurst = {
      id,
      kind,
      pos: { ...port.pos },
      angleDeg: dirToAngleDeg({ x: -port.dir.x, y: -port.dir.y })
    };
    this.activeBursts = [...this.activeBursts, burst];

    const timer = setTimeout(() => {
      this.burstTimers.delete(id);
      this.activeBursts = this.activeBursts.filter((b) => b.id !== id);
    }, BURST_TTL_MS[kind]);
    this.burstTimers.set(id, timer);
  }

  private triggerKick(targetId: string) {
    this.kickCounter += 1;
    this.kickSeqs = { ...this.kickSeqs, [targetId]: this.kickCounter };
  }
}
