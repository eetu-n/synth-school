<script lang="ts">
  import { generateUnlockMotes } from '$lib/learningPath/effects/moduleUnlockAnimation';

  let { active = false, seq = 0 }: { active?: boolean; seq?: number } = $props();

  const motes = $derived.by(() => {
    if (!active || seq <= 0) return [];
    return generateUnlockMotes();
  });
</script>

<div
  class="absolute inset-0 overflow-hidden rounded-[inherit] pointer-events-none"
  aria-hidden="true"
>
  {#if active && seq > 0}
    {#key seq}
      <div class="unlock-sheen"></div>
    {/key}
  {/if}
</div>

{#if active && seq > 0}
  {#key seq}
    <div
      class="unlock-rim-flash absolute -inset-[2px] rounded-3xl pointer-events-none"
      aria-hidden="true"
    ></div>

    <div class="absolute left-6 right-6 -bottom-[3px] pointer-events-none" aria-hidden="true">
      <div class="seam-bleed-bar h-[4px] rounded-full"></div>
      <div class="seam-bleed-spill absolute left-2 right-2 top-[2px] h-9"></div>
    </div>

    <div class="absolute inset-0 pointer-events-none overflow-visible" aria-hidden="true">
      {#each motes as mote, idx (idx)}
        <span
          class="unlock-mote absolute rounded-full"
          class:unlock-mote-gold={mote.gold}
          style="left: {mote.left}%; top: {mote.top}%; width: {mote.size}px; height: {mote.size}px; --mote-dx: {mote.driftX}px; --mote-dy: {mote.riseY}px; animation-duration: {mote.dur}ms; animation-delay: {mote.delay}ms;"
        ></span>
      {/each}
    </div>
  {/key}
{/if}

<style>
  .unlock-sheen {
    position: absolute;
    inset: -25% -60%;
    pointer-events: none;
    background: linear-gradient(
      115deg,
      transparent 22%,
      color-mix(in srgb, var(--color-glow-gold) 24%, transparent) 38%,
      color-mix(in srgb, var(--color-accent) 44%, white) 50%,
      color-mix(in srgb, var(--color-accent) 24%, transparent) 62%,
      transparent 78%
    );
    animation: synth-unlock-sheen 820ms cubic-bezier(0.22, 1, 0.36, 1) 680ms both;
  }

  :global(.dark) .unlock-sheen {
    background: linear-gradient(
      115deg,
      transparent 22%,
      color-mix(in srgb, var(--color-glow-gold) 28%, transparent) 38%,
      color-mix(in srgb, white 58%, transparent) 50%,
      color-mix(in srgb, var(--color-accent) 40%, transparent) 62%,
      transparent 78%
    );
  }

  .unlock-rim-flash {
    animation: synth-unlock-rim-flash 740ms ease-out 650ms both;
  }

  .seam-bleed-bar {
    background: linear-gradient(
      90deg,
      color-mix(in srgb, var(--color-glow-gold) 20%, transparent),
      var(--color-glow-pale) 22%,
      var(--color-accent) 50%,
      var(--color-glow-pale) 78%,
      color-mix(in srgb, var(--color-glow-gold) 20%, transparent)
    );
    box-shadow:
      0 0 12px color-mix(in srgb, var(--color-glow-gold) 90%, transparent),
      0 2px 16px color-mix(in srgb, var(--color-accent) 75%, transparent);
    transform-origin: center;
    animation: synth-seam-bleed-bar 1050ms ease-out 1280ms both;
  }

  .seam-bleed-spill {
    background: radial-gradient(
      ellipse 58% 100% at 50% 0%,
      color-mix(in srgb, var(--color-glow-pale) 72%, transparent),
      color-mix(in srgb, var(--color-accent) 45%, transparent) 55%,
      transparent 100%
    );
    filter: blur(6px);
    transform-origin: top center;
    animation: synth-seam-bleed-spill 1050ms ease-out 1280ms both;
  }

  .unlock-mote {
    background: radial-gradient(circle, var(--color-glow-lavender) 18%, var(--color-accent) 68%, transparent 100%);
    box-shadow: 0 0 8px color-mix(in srgb, var(--color-accent) 85%, transparent);
    animation-name: synth-unlock-mote;
    animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
    animation-fill-mode: both;
  }

  .unlock-mote.unlock-mote-gold {
    background: radial-gradient(circle, var(--color-glow-cream) 20%, var(--color-glow-gold) 70%, transparent 100%);
    box-shadow: 0 0 9px color-mix(in srgb, var(--color-glow-gold) 90%, transparent);
  }

  @keyframes synth-unlock-sheen {
    0% {
      transform: translateX(-75%) skewX(-18deg);
      opacity: 0;
    }
    20% {
      opacity: 1;
    }
    80% {
      opacity: 0.95;
    }
    100% {
      transform: translateX(75%) skewX(-18deg);
      opacity: 0;
    }
  }

  @keyframes synth-unlock-rim-flash {
    0% {
      box-shadow: 0 0 0 0 transparent;
      opacity: 0;
    }
    22% {
      box-shadow:
        0 0 0 3px color-mix(in srgb, var(--color-glow-gold) 85%, transparent),
        0 0 24px color-mix(in srgb, var(--color-accent) 75%, transparent);
      opacity: 1;
    }
    100% {
      box-shadow:
        0 0 0 1px transparent,
        0 0 36px transparent;
      opacity: 0;
    }
  }

  @keyframes synth-seam-bleed-bar {
    0% {
      transform: scaleX(0.55);
      opacity: 0;
    }
    30% {
      transform: scaleX(0.92);
      opacity: 0.72;
    }
    49% {
      transform: scaleX(1.04);
      opacity: 1;
    }
    64% {
      transform: scaleX(1);
      opacity: 0.85;
    }
    100% {
      transform: scaleX(0.85);
      opacity: 0;
    }
  }

  @keyframes synth-seam-bleed-spill {
    0% {
      transform: scaleY(0.3);
      opacity: 0;
    }
    30% {
      transform: scaleY(0.75);
      opacity: 0.68;
    }
    49% {
      transform: scaleY(1.15);
      opacity: 1;
    }
    64% {
      transform: scaleY(1);
      opacity: 0.78;
    }
    100% {
      transform: scaleY(0.5);
      opacity: 0;
    }
  }

  @keyframes synth-unlock-mote {
    0% {
      transform: translate(0, 0) scale(0.4);
      opacity: 0;
    }
    22% {
      transform: translate(calc(var(--mote-dx) * 0.3), calc(var(--mote-dy) * 0.25)) scale(1.15);
      opacity: 0.95;
    }
    100% {
      transform: translate(var(--mote-dx), var(--mote-dy)) scale(0.25);
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .unlock-sheen,
    .unlock-rim-flash,
    .seam-bleed-bar,
    .seam-bleed-spill,
    .unlock-mote {
      animation: none;
      opacity: 0;
    }
  }
</style>
