<script module lang="ts">
  const HALO_FOCAL_X = 10.5;
  const HALO_MASK_RADIUS = 61;
  const HALO_MASK_STEPS = 12;
  const HALO_RAY_INDICES = Array.from({ length: 24 }, (_, i) => i);
  const haloMaskSectors = Array.from({ length: HALO_MASK_STEPS }, (_, step) => {
    const k = step + 1;
    const t = k / HALO_MASK_STEPS;
    const prevT = step / HALO_MASK_STEPS;
    const targetAlpha = t * t * (3 - 2 * t);
    const prevAlpha = prevT * prevT * (3 - 2 * prevT);
    const opacity = (targetAlpha - prevAlpha) / (1 - prevAlpha);

    const halfAngleRad = ((36 - step * 2) * Math.PI) / 180;
    const endX = -HALO_MASK_RADIUS * Math.cos(halfAngleRad);
    const endY = HALO_MASK_RADIUS * Math.sin(halfAngleRad);

    return {
      d: `M 0 0 L ${endX} ${-endY} A ${HALO_MASK_RADIUS} ${HALO_MASK_RADIUS} 0 0 0 ${endX} ${endY} Z`,
      opacity
    };
  });
</script>

<script lang="ts">
  import { JACK_HEIGHT, JACK_LENGTH } from '$lib/learningPath/geometry';
  import { prefersReducedMotion } from '$lib/utils/reducedMotion';

  let {
    active = false,
    charge = 0,
    class: className = ''
  }: {
    active?: boolean;
    charge?: number;
    class?: string;
  } = $props();

  const uid = $props.id();
  const radialGradId = `jack-halo-grad-${uid}`;
  const maskId = `jack-halo-mask-${uid}`;

  const level = $derived(Math.max(0, Math.min(1, charge)));
  const haloSpin = $derived(prefersReducedMotion() ? 0 : level * 90);
  const haloScale = $derived(1 + level * 0.75);
  const showAura = $derived(active || level > 0.01);
</script>

{#if showAura}
  <svg
    width={JACK_LENGTH}
    height={JACK_HEIGHT}
    viewBox="0 {-JACK_HEIGHT / 2} {JACK_LENGTH} {JACK_HEIGHT}"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    overflow="visible"
    class="block select-none {className}"
    aria-hidden="true"
  >
    <defs>
      <radialGradient id={radialGradId} cx="0" cy="0" r="57" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="white" stop-opacity="1" />
        <stop offset="60%" stop-color="white" stop-opacity="1" />
        <stop offset="100%" stop-color="white" stop-opacity="0" />
      </radialGradient>
      <mask id={maskId} maskUnits="userSpaceOnUse" x="-140" y="-140" width="280" height="280">
        {#each haloMaskSectors as sector, idx (idx)}
          <path d={sector.d} fill="url(#{radialGradId})" opacity={sector.opacity} />
        {/each}
      </mask>
    </defs>

    <g
      transform="translate({HALO_FOCAL_X}, 0) scale({haloScale})"
      mask="url(#{maskId})"
      class="pointer-events-none"
    >
      <circle r="41" fill="var(--color-glow-brass)" opacity={0.16 + level * 0.34} />
      {#if level > 0.01}
        <circle r={23 + level * 18} fill="var(--color-glow-cream)" opacity={level * 0.65} />
      {/if}
      <g transform="rotate({haloSpin})">
        <g class="jack-halo-rays">
          {#each HALO_RAY_INDICES as i (i)}
            {@const isLong = i % 2 === 0}
            <path
              d={isLong
                ? 'M 1.2 -0.35 L 50 -4.1 Q 52.2 0 50 4.1 L 1.2 0.35 Z'
                : 'M 1.2 -0.25 L 40 -3.0 Q 42 0 40 3.0 L 1.2 0.25 Z'}
              fill="var(--color-glow-brass)"
              opacity={(isLong ? 0.55 : 0.35) + level * 0.35}
              transform="rotate({i * 15})"
            />
          {/each}
        </g>
      </g>
    </g>
  </svg>
{/if}

<style>
  .jack-halo-rays {
    animation: jack-halo-spin 12s linear infinite;
    transform-origin: 0px 0px;
  }

  @keyframes jack-halo-spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .jack-halo-rays {
      animation: none;
    }
  }
</style>
