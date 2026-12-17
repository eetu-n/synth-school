<svelte:options namespace="svg" />

<script module lang="ts">
  interface DetentTick {
    angle: number;
    len: number;
    width: number;
    dist: number;
    dur: number;
    delay: number;
    gold: boolean;
  }

  interface SparkStreak {
    angle: number;
    len: number;
    width: number;
    dist: number;
    dur: number;
    delay: number;
    gold: boolean;
  }

  interface EmberDot {
    angle: number;
    r: number;
    dist: number;
    dur: number;
    delay: number;
    tone: 'pale' | 'gold' | 'accent';
  }

  const SESSION_SEED = Math.floor(Math.random() * 0xffffffff) >>> 0;

  function createRng(seed: number): () => number {
    let a = (seed ^ SESSION_SEED) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rngRange(rng: () => number, min: number, max: number): number {
    return min + rng() * (max - min);
  }

  function stratifiedAngle(
    rng: () => number,
    minDeg: number,
    maxDeg: number,
    index: number,
    perSide: number,
    side: -1 | 1
  ): number {
    const bin = (maxDeg - minDeg) / perSide;
    const deg = minDeg + (index + rngRange(rng, 0.12, 0.88)) * bin;
    return Number((side * deg).toFixed(1));
  }

  function generateDetentTicks(rng: () => number): DetentTick[] {
    const perSide = 2;
    const ticks: DetentTick[] = [];
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < perSide; i++) {
        ticks.push({
          angle: stratifiedAngle(rng, 88, 148, i, perSide, side),
          len: Number(rngRange(rng, 12, 18).toFixed(1)),
          width: Number(rngRange(rng, 2.6, 3.3).toFixed(1)),
          dist: Math.round(rngRange(rng, 58, 82)),
          dur: Math.round(rngRange(rng, 430, 550)),
          delay: Math.round(rngRange(rng, 0, 25)),
          gold: (i + (side > 0 ? 1 : 0)) % 2 === 0
        });
      }
    }
    return ticks;
  }

  function generateSparkStreaks(rng: () => number): SparkStreak[] {
    const perSide = 5;
    const sparks: SparkStreak[] = [];
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < perSide; i++) {
        sparks.push({
          angle: stratifiedAngle(rng, 68, 162, i, perSide, side),
          len: Number(rngRange(rng, 18, 30).toFixed(1)),
          width: Number(rngRange(rng, 2.8, 4.0).toFixed(1)),
          dist: Math.round(rngRange(rng, 74, 132)),
          dur: Math.round(rngRange(rng, 560, 780)),
          delay: Math.round(rngRange(rng, 0, 40)),
          gold: (i + (side > 0 ? 1 : 0)) % 2 === 0
        });
      }
    }
    return sparks;
  }

  function generateEmberDots(rng: () => number): EmberDot[] {
    const perSide = 3;
    const embers: EmberDot[] = [];
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < perSide; i++) {
        embers.push({
          angle: stratifiedAngle(rng, 74, 154, i, perSide, side),
          r: Number(rngRange(rng, 2.6, 3.9).toFixed(1)),
          dist: Math.round(rngRange(rng, 92, 152)),
          dur: Math.round(rngRange(rng, 680, 930)),
          delay: Math.round(rngRange(rng, 25, 65)),
          tone: (['pale', 'gold', 'accent'] as const)[(i + (side > 0 ? 1 : 0)) % 3]
        });
      }
    }
    return embers;
  }
</script>

<script lang="ts">
  import type { PatchBurst } from '$lib/learningPath/types';

  let { bursts = [] }: { bursts: PatchBurst[] } = $props();

  const renderedBursts = $derived(
    bursts.map((burst) => {
      const rng = createRng(Math.imul(burst.id, 0x9e3779b1));
      return {
        burst,
        ticks: burst.kind === 'detent' ? generateDetentTicks(rng) : [],
        sparks: burst.kind === 'impact' ? generateSparkStreaks(rng) : [],
        embers: burst.kind === 'impact' ? generateEmberDots(rng) : []
      };
    })
  );
</script>

{#each renderedBursts as { burst, ticks, sparks, embers } (burst.id)}
  <g
    transform="translate({burst.pos.x}, {burst.pos.y}) rotate({burst.angleDeg})"
    class="pointer-events-none"
  >
    {#if burst.kind === 'engage'}
      <circle
        cx="0"
        cy="0"
        r="72"
        fill="none"
        stroke="var(--color-glow-brass)"
        stroke-width="2.5"
        class="burst-engage-ring"
      />
      <circle cx="0" cy="0" r="9" fill="var(--color-glow-pale)" class="burst-bore-flash" />
    {:else if burst.kind === 'detent'}
      <circle
        cx="0"
        cy="0"
        r="56"
        fill="none"
        stroke="var(--color-glow-gold)"
        stroke-width="3"
        class="burst-detent-ring"
      />
      <circle cx="0" cy="0" r="11" fill="var(--color-glow-cream)" class="burst-bore-flash" />
      {#each ticks as tick, idx (idx)}
        <g transform="rotate({tick.angle})">
          <rect
            x="6"
            y={-tick.width / 2}
            width={tick.len}
            height={tick.width}
            rx={tick.width / 2}
            fill={tick.gold ? 'var(--color-glow-gold)' : 'var(--color-accent)'}
            class="burst-spark"
            style="--spark-dist: {tick.dist}px; animation-duration: {tick.dur}ms; animation-delay: {tick.delay}ms;"
          />
        </g>
      {/each}
    {:else}
      <circle cx="0" cy="0" r="15" fill="var(--color-glow-cream)" class="burst-flash-core" />
      <circle
        cx="0"
        cy="0"
        r="14"
        fill="none"
        stroke="var(--color-glow-amber)"
        stroke-width="4"
        class="burst-ring-inner"
      />
      <circle
        cx="0"
        cy="0"
        r="18"
        fill="none"
        stroke={'var(--color-accent)'}
        stroke-width="3.5"
        class="burst-ring-outer"
      />
      <circle
        cx="0"
        cy="0"
        r="20"
        fill="none"
        stroke="var(--color-glow-pale)"
        stroke-width="2"
        class="burst-ring-echo"
      />

      {#each sparks as spark, idx (idx)}
        <g transform="rotate({spark.angle})">
          <rect
            x="6"
            y={-spark.width / 2}
            width={spark.len}
            height={spark.width}
            rx={spark.width / 2}
            fill={spark.gold ? 'var(--color-glow-gold)' : 'var(--color-accent)'}
            class="burst-spark"
            style="--spark-dist: {spark.dist}px; animation-duration: {spark.dur}ms; animation-delay: {spark.delay}ms;"
          />
        </g>
      {/each}

      {#each embers as dot, idx (idx)}
        <g transform="rotate({dot.angle})">
          <circle
            cx="10"
            cy="0"
            r={dot.r}
            fill={dot.tone === 'pale' ? 'var(--color-glow-pale)' : dot.tone === 'gold' ? 'var(--color-glow-gold)' : 'var(--color-accent)'}
            class="burst-ember"
            style="--ember-dist: {dot.dist}px; animation-duration: {dot.dur}ms; animation-delay: {dot.delay}ms;"
          />
        </g>
      {/each}
    {/if}
  </g>
{/each}

<style>
  .burst-engage-ring {
    animation: patch-burst-engage-ring 460ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
    transform-origin: 0px 0px;
  }

  .burst-detent-ring {
    animation: patch-burst-detent-ring 480ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
    transform-origin: 0px 0px;
  }

  .burst-bore-flash {
    animation: patch-burst-bore-flash 300ms ease-out forwards;
    transform-origin: 0px 0px;
  }

  .burst-flash-core {
    animation: patch-burst-flash 320ms ease-out forwards;
    transform-origin: 0px 0px;
  }

  .burst-ring-inner {
    animation: patch-burst-ring-inner 580ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
    transform-origin: 0px 0px;
  }

  .burst-ring-outer {
    animation: patch-burst-ring-outer 760ms cubic-bezier(0.16, 1, 0.3, 1) 40ms both;
    transform-origin: 0px 0px;
  }

  .burst-ring-echo {
    animation: patch-burst-ring-echo 900ms cubic-bezier(0.16, 1, 0.3, 1) 90ms both;
    transform-origin: 0px 0px;
  }

  .burst-spark {
    animation-name: patch-burst-spark;
    animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
    animation-fill-mode: both;
    transform-box: fill-box;
    transform-origin: right center;
  }

  .burst-ember {
    animation-name: patch-burst-ember;
    animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
    animation-fill-mode: both;
    transform-box: fill-box;
    transform-origin: center;
  }

  @keyframes patch-burst-engage-ring {
    0% {
      transform: scale(1);
      opacity: 0;
    }
    25% {
      opacity: 0.75;
    }
    100% {
      transform: scale(0.25);
      opacity: 0;
    }
  }

  @keyframes patch-burst-detent-ring {
    0% {
      transform: scale(1);
      opacity: 0;
    }
    22% {
      opacity: 0.95;
    }
    100% {
      transform: scale(0.2);
      opacity: 0;
    }
  }

  @keyframes patch-burst-bore-flash {
    0% {
      transform: scale(0.4);
      opacity: 0.9;
    }
    100% {
      transform: scale(2.1);
      opacity: 0;
    }
  }

  @keyframes patch-burst-flash {
    0% {
      transform: scale(0.5);
      opacity: 0.95;
    }
    100% {
      transform: scale(2.5);
      opacity: 0;
    }
  }

  @keyframes patch-burst-ring-inner {
    0% {
      transform: scale(0.5);
      opacity: 0.95;
    }
    100% {
      transform: scale(4.6);
      opacity: 0;
    }
  }

  @keyframes patch-burst-ring-outer {
    0% {
      transform: scale(0.5);
      opacity: 0.9;
    }
    100% {
      transform: scale(6.0);
      opacity: 0;
    }
  }

  @keyframes patch-burst-ring-echo {
    0% {
      transform: scale(0.6);
      opacity: 0.65;
    }
    100% {
      transform: scale(7.2);
      opacity: 0;
    }
  }

  @keyframes patch-burst-spark {
    0% {
      transform: translateX(0) scaleX(0.4);
      opacity: 0;
    }
    18% {
      opacity: 1;
    }
    100% {
      transform: translateX(var(--spark-dist)) scaleX(0.25);
      opacity: 0;
    }
  }

  @keyframes patch-burst-ember {
    0% {
      transform: translateX(0) scale(0.6);
      opacity: 0;
    }
    20% {
      opacity: 0.95;
    }
    100% {
      transform: translateX(var(--ember-dist)) scale(0.2);
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .burst-engage-ring,
    .burst-detent-ring,
    .burst-bore-flash,
    .burst-flash-core,
    .burst-ring-inner,
    .burst-ring-outer,
    .burst-ring-echo,
    .burst-spark,
    .burst-ember {
      animation: none;
      opacity: 0;
    }
  }
</style>
