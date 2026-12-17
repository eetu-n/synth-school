<svelte:options namespace="svg" />

<script module lang="ts">
  import { RACK_GRID_OFFSET as GRID_OFFSET, RACK_GRID_SPACING as GRID_SPACING } from '$lib/learningPath/geometry';
  import type { Vec2 } from '$lib/learningPath/types';

  const RIPPLE_RADIUS = 480;
  const MAX_PROPAGATION_MS = 820;

  interface RippleDot {
    key: string;
    x: number;
    y: number;
    delay: number;
    peakOpacity: number;
    warm: boolean;
  }

  function computeRippleDots(pos: Vec2, rackWidth: number, rackHeight: number): RippleDot[] {
    const minGx = Math.max(0, Math.floor((pos.x - RIPPLE_RADIUS - GRID_OFFSET) / GRID_SPACING));
    const maxGx = Math.ceil((pos.x + RIPPLE_RADIUS - GRID_OFFSET) / GRID_SPACING);
    const minGy = Math.max(0, Math.floor((pos.y - RIPPLE_RADIUS - GRID_OFFSET) / GRID_SPACING));
    const maxGy = Math.ceil((pos.y + RIPPLE_RADIUS - GRID_OFFSET) / GRID_SPACING);

    const dots: RippleDot[] = [];
    for (let gx = minGx; gx <= maxGx; gx++) {
      const x = gx * GRID_SPACING + GRID_OFFSET;
      if (x < 0 || (rackWidth > 0 && x > rackWidth)) continue;

      for (let gy = minGy; gy <= maxGy; gy++) {
        const y = gy * GRID_SPACING + GRID_OFFSET;
        if (y < 0 || (rackHeight > 0 && y > rackHeight)) continue;

        const dist = Math.hypot(x - pos.x, y - pos.y);
        if (dist > RIPPLE_RADIUS) continue;

        const norm = dist / RIPPLE_RADIUS;
        const delay = Math.round(norm * MAX_PROPAGATION_MS);
        const peakOpacity = Number(((1 - norm * 0.62) * 0.92).toFixed(2));
        const warm = norm < 0.45;
        dots.push({ key: `${gx}-${gy}`, x, y, delay, peakOpacity, warm });
      }
    }
    return dots;
  }
</script>

<script lang="ts">
  import type { PatchBurst } from '$lib/learningPath/types';

  let {
    bursts = [],
    rackWidth = 0,
    rackHeight = 0
  }: {
    bursts: PatchBurst[];
    rackWidth?: number;
    rackHeight?: number;
  } = $props();

  const ripples = $derived(
    bursts
      .filter((b) => b.kind === 'impact')
      .map((burst) => ({
        burst,
        dots: computeRippleDots(burst.pos, rackWidth, rackHeight)
      }))
  );
</script>

{#each ripples as { burst, dots } (burst.id)}
  <g class="pointer-events-none">
    <g transform="translate({burst.pos.x}, {burst.pos.y})">
      <circle
        cx="0"
        cy="0"
        r="32"
        fill="none"
        stroke="var(--color-accent)"
        stroke-width="2"
        class="grid-ripple-outer"
      />
      <circle
        cx="0"
        cy="0"
        r="24"
        fill="none"
        stroke="var(--color-glow-gold)"
        stroke-width="1.5"
        class="grid-ripple-inner"
      />
    </g>
    {#each dots as dot (dot.key)}
      <circle
        cx={dot.x}
        cy={dot.y}
        r="3"
        fill={dot.warm ? 'var(--color-glow-gold)' : 'var(--color-accent)'}
        class="grid-dot-pulse"
        style="--dot-peak: {dot.peakOpacity}; animation-delay: {dot.delay}ms;"
      />
    {/each}
  </g>
{/each}

<style>
  .grid-ripple-outer {
    animation: rack-grid-ripple-outer 1250ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
    transform-origin: 0px 0px;
  }

  .grid-ripple-inner {
    animation: rack-grid-ripple-inner 900ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
    transform-origin: 0px 0px;
  }

  .grid-dot-pulse {
    animation: rack-grid-dot-pulse 560ms ease-out both;
    transform-box: fill-box;
    transform-origin: center;
  }

  @keyframes rack-grid-ripple-outer {
    0% {
      transform: scale(0.5);
      opacity: 0.52;
    }
    100% {
      transform: scale(15.2);
      opacity: 0;
    }
  }

  @keyframes rack-grid-ripple-inner {
    0% {
      transform: scale(0.5);
      opacity: 0.5;
    }
    100% {
      transform: scale(10.5);
      opacity: 0;
    }
  }

  @keyframes rack-grid-dot-pulse {
    0% {
      transform: scale(0.5);
      opacity: 0;
    }
    32% {
      transform: scale(2.15);
      opacity: var(--dot-peak);
    }
    100% {
      transform: scale(0.6);
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .grid-ripple-outer,
    .grid-ripple-inner,
    .grid-dot-pulse {
      animation: none;
      opacity: 0;
    }
  }
</style>
