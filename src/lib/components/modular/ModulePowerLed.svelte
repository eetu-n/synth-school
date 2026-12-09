<script lang="ts">
  let {
    phase = 'off',
    class: className = ''
  }: {
    phase?: 'off' | 'warming' | 'igniting' | 'on';
    class?: string;
  } = $props();
</script>

<div
  class="power-led-bezel w-4 h-4 rounded-full flex items-center justify-center pointer-events-none {className}"
  aria-hidden="true"
>
  <span
    class="power-led-lens relative block w-2.5 h-2.5 rounded-full"
    class:led-off={phase === 'off'}
    class:led-warming={phase === 'warming'}
    class:led-igniting={phase === 'igniting'}
    class:led-on={phase === 'on'}
  >
    <span class="power-led-glint absolute left-[2px] top-[1.5px] w-[2.5px] h-[2.5px] rounded-full bg-white"></span>
  </span>
</div>

<style>
  .power-led-bezel {
    background: linear-gradient(145deg, var(--color-led-bezel-from), var(--color-led-bezel-to));
    border: 1.5px solid var(--color-led-bezel-border);
    box-shadow:
      inset 0 1px 2px var(--color-led-bezel-inset),
      0 1px 0 var(--color-led-bezel-rim);
  }

  .power-led-lens {
    transition:
      background-color 220ms ease,
      box-shadow 220ms ease;
  }

  .power-led-glint {
    opacity: 0.3;
  }

  .led-off .power-led-glint {
    opacity: 0.14;
  }

  .led-off {
    background: radial-gradient(
      circle at 35% 35%,
      var(--color-led-off-from),
      var(--color-led-off-mid) 65%,
      var(--color-led-off-to)
    );
  }

  .led-warming {
    background: radial-gradient(
      circle at 35% 35%,
      var(--color-glow-amber-light),
      var(--color-glow-amber) 55%,
      var(--color-glow-amber-deep)
    );
    animation: synth-led-warming 280ms ease-in-out infinite alternate;
  }

  .led-igniting {
    background: radial-gradient(
      circle at 35% 35%,
      color-mix(in srgb, var(--color-primary) 55%, white) 10%,
      var(--color-primary) 55%,
      var(--color-primary-deep)
    );
    animation: synth-led-ignite 680ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  .led-on {
    background: radial-gradient(
      circle at 35% 35%,
      color-mix(in srgb, var(--color-primary) 68%, white) 5%,
      var(--color-primary) 50%,
      var(--color-primary-deep)
    );
    box-shadow:
      0 0 8px 1px color-mix(in srgb, var(--color-primary) 78%, transparent),
      inset 0 1px 1px color-mix(in srgb, white 22%, transparent);
  }

  @keyframes synth-led-warming {
    0% {
      transform: scale(0.92);
      box-shadow: 0 0 4px color-mix(in srgb, var(--color-glow-amber) 55%, transparent);
    }
    100% {
      transform: scale(1.1);
      box-shadow: 0 0 12px 2px color-mix(in srgb, var(--color-glow-gold) 95%, transparent);
    }
  }

  @keyframes synth-led-ignite {
    0% {
      transform: scale(1.3);
      box-shadow:
        0 0 16px 4px color-mix(in srgb, var(--color-glow-gold) 90%, transparent),
        0 0 24px color-mix(in srgb, var(--color-primary) 95%, transparent);
    }
    100% {
      transform: scale(1);
      box-shadow:
        0 0 8px 1px color-mix(in srgb, var(--color-primary) 78%, transparent),
        inset 0 1px 1px color-mix(in srgb, white 22%, transparent);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .led-warming,
    .led-igniting {
      animation: none;
    }
  }
</style>
