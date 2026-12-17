export interface UnlockMote {
  left: number;
  top: number;
  driftX: number;
  riseY: number;
  size: number;
  delay: number;
  dur: number;
  gold: boolean;
}

export const OPEN_DELAY_MS = 1300;
export const POWER_ON_DELAY_MS = OPEN_DELAY_MS / 2;
export const OPEN_UNLATCH_MS = 400;
export const OPEN_PAUSE_MS = 320;
export const OPEN_STAGE1_SLIDE_MS = 180;
export const OPEN_STAGE2_SLIDE_MS = 260;
export const OPEN_RECOIL_MS = 130;

export const CLOSE_STAGE1_DELAY_MS = 85;
export const CLOSE_SLIDE_MS = 400;
export const CLOSE_PAUSE_MS = 55;
export const CLOSE_SNAP_MS = 75;

const OPEN_UNLATCH_EASING = OPEN_UNLATCH_MS > 0 ? 'cubic-bezier(0.2, 0.9, 0.3, 1)' : 'linear';
export const OPEN_UNLATCH_END_MS = OPEN_DELAY_MS + OPEN_UNLATCH_MS;
const OPEN_PAUSE_END_MS = OPEN_UNLATCH_END_MS + OPEN_PAUSE_MS;

export const OPEN_TOTAL_MS = Math.max(
  1,
  OPEN_PAUSE_END_MS + Math.max(OPEN_STAGE1_SLIDE_MS, OPEN_STAGE2_SLIDE_MS) + OPEN_RECOIL_MS
);
export const CLOSE_TOTAL_MS = Math.max(1, CLOSE_SLIDE_MS + CLOSE_PAUSE_MS + CLOSE_SNAP_MS);

const KICK_DISTANCE_PX = 7;
const KICK_RECOIL_PX = 2;
export const KICK_DURATION_MS = 320;

export const CHASSIS_RUMBLE_KEYFRAMES: Keyframe[] = [
  { transform: 'translate(0px, 0px)', offset: 0 },
  { transform: 'translate(-1.5px, 0.8px)', offset: 0.14 },
  { transform: 'translate(1.8px, -0.8px)', offset: 0.28 },
  { transform: 'translate(-2px, -0.6px)', offset: 0.44 },
  { transform: 'translate(2.2px, 0.9px)', offset: 0.6 },
  { transform: 'translate(-1.6px, 0.7px)', offset: 0.76 },
  { transform: 'translate(1.2px, -0.5px)', offset: 0.9 },
  { transform: 'translate(0px, 0px)', offset: 1 }
];

export const CHASSIS_RUMBLE_OPTIONS: KeyframeAnimationOptions = {
  delay: OPEN_UNLATCH_END_MS - 20,
  duration: OPEN_PAUSE_MS + 10
};

function randomRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Generates stratified floating motes across the card width for the module unlock effect. */
export function generateUnlockMotes(count = 10): UnlockMote[] {
  const binWidth = 84 / count;
  return Array.from({ length: count }, (_, i) => ({
    left: Number((8 + (i + randomRange(0.15, 0.85)) * binWidth).toFixed(1)),
    top: Number(randomRange(16, 52).toFixed(1)),
    driftX: Number(randomRange(-16, 16).toFixed(1)),
    riseY: Number((-randomRange(50, 94)).toFixed(1)),
    size: Number(randomRange(4.2, 7.0).toFixed(1)),
    delay: Math.round(randomRange(680, 850)),
    dur: Math.round(randomRange(640, 820)),
    gold: i % 2 === 0
  }));
}

/** Builds WAAPI keyframes for opening a platform stage from `closedY` with unlatch, pause, slide, and recoil. */
export function buildOpenKeyframes(
  closedY: string,
  unlatchY: string,
  slideMs: number,
  recoilOffsetPx: number
): Keyframe[] {
  const frames: Keyframe[] = [
    {
      transform: `translateY(${closedY})`,
      offset: 0,
      easing: OPEN_DELAY_MS > 0 ? 'linear' : OPEN_UNLATCH_EASING
    }
  ];

  if (OPEN_DELAY_MS > 0) {
    frames.push({
      transform: `translateY(${closedY})`,
      offset: OPEN_DELAY_MS / OPEN_TOTAL_MS,
      easing: OPEN_UNLATCH_EASING
    });
  }

  if (OPEN_UNLATCH_MS > 0) {
    frames.push({
      transform: `translateY(${unlatchY})`,
      offset: OPEN_UNLATCH_END_MS / OPEN_TOTAL_MS,
      easing: 'linear'
    });
  }

  if (OPEN_PAUSE_MS > 0) {
    frames.push({
      transform: `translateY(${unlatchY})`,
      offset: OPEN_PAUSE_END_MS / OPEN_TOTAL_MS,
      easing: 'cubic-bezier(0.18, 0.9, 0.25, 1)'
    });
  }

  const slideEndMs = OPEN_PAUSE_END_MS + slideMs;
  const recoilEndMs = slideEndMs + OPEN_RECOIL_MS;

  frames.push({
    transform: 'translateY(0)',
    offset: slideEndMs / OPEN_TOTAL_MS,
    easing: OPEN_RECOIL_MS > 0 ? 'ease-out' : 'linear'
  });

  if (OPEN_RECOIL_MS > 0) {
    frames.push({
      transform: `translateY(${recoilOffsetPx}px)`,
      offset: (slideEndMs + OPEN_RECOIL_MS / 2) / OPEN_TOTAL_MS,
      easing: 'ease-in'
    });
    frames.push({
      transform: 'translateY(0)',
      offset: recoilEndMs / OPEN_TOTAL_MS
    });
  }

  if (recoilEndMs < OPEN_TOTAL_MS) {
    frames.push({ transform: 'translateY(0)', offset: 1 });
  }

  return frames;
}

/** Builds WAAPI keyframes for closing a platform stage back to `closedY`. */
export function buildCloseKeyframes(closedY: string, pauseY: string, delayMs: number): Keyframe[] {
  const clampedDelay = Math.min(delayMs, CLOSE_SLIDE_MS);
  const frames: Keyframe[] = [{ transform: 'translateY(0)', offset: 0, easing: 'linear' }];

  if (clampedDelay > 0 && clampedDelay < CLOSE_SLIDE_MS) {
    frames.push({
      transform: 'translateY(0)',
      offset: clampedDelay / CLOSE_TOTAL_MS,
      easing: 'linear'
    });
  }

  frames.push({
    transform: `translateY(${pauseY})`,
    offset: CLOSE_SLIDE_MS / CLOSE_TOTAL_MS,
    easing: 'linear'
  });

  if (CLOSE_PAUSE_MS > 0) {
    frames.push({
      transform: `translateY(${pauseY})`,
      offset: (CLOSE_SLIDE_MS + CLOSE_PAUSE_MS) / CLOSE_TOTAL_MS,
      easing: 'cubic-bezier(0.4, 0, 1, 1)'
    });
  }

  frames.push({ transform: `translateY(${closedY})`, offset: 1 });
  return frames;
}

/** Builds WAAPI keyframes for the chassis seat-impact kick along the rack's cross axis. */
export function buildChassisKickKeyframes(isVertical: boolean): Keyframe[] {
  const dx = isVertical ? 0 : KICK_DISTANCE_PX;
  const dy = isVertical ? -KICK_DISTANCE_PX : 0;
  const recoilX = isVertical ? 0 : -KICK_RECOIL_PX;
  const recoilY = isVertical ? KICK_RECOIL_PX : 0;

  return [
    { transform: 'translate(0px, 0px)', offset: 0 },
    {
      transform: `translate(${dx}px, ${dy}px)`,
      offset: 0.32,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
    },
    { transform: `translate(${recoilX}px, ${recoilY}px)`, offset: 0.72, easing: 'ease-out' },
    { transform: 'translate(0px, 0px)', offset: 1 }
  ];
}
