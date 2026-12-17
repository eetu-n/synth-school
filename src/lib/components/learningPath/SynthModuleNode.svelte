<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import {
    DESKTOP_CARD_WIDTH,
    MOBILE_CARD_WIDTH,
    MOBILE_HANDLE_OFFSET_X
  } from '$lib/learningPath/geometry';
  import {
    CHASSIS_RUMBLE_KEYFRAMES,
    CHASSIS_RUMBLE_OPTIONS,
    CLOSE_STAGE1_DELAY_MS,
    CLOSE_TOTAL_MS,
    KICK_DURATION_MS,
    OPEN_DELAY_MS,
    OPEN_STAGE1_SLIDE_MS,
    OPEN_STAGE2_SLIDE_MS,
    OPEN_TOTAL_MS,
    POWER_ON_DELAY_MS,
    buildChassisKickKeyframes,
    buildCloseKeyframes,
    buildOpenKeyframes
  } from '$lib/learningPath/effects/moduleUnlockAnimation';
  import type {
    LayoutedModuleNode,
    NodeMeasurements,
    RackAxis
  } from '$lib/learningPath/types';
  import JackHalo from './effects/JackHalo.svelte';
  import ModulePowerLed from './ModulePowerLed.svelte';
  import ModuleUnlockEffects from './effects/ModuleUnlockEffects.svelte';
  import TsJack from './TsJack.svelte';
  import { prefersReducedMotion } from '$lib/utils/reducedMotion';

  const PLATFORM_INSET_X = 22; // mx-5 (20px) + border-x-2 (2px)

  let {
    node,
    axis = 'x',
    selected = false,
    unlocked = true,
    connectable = false,
    insertScrub = 0,
    impactSeq = 0,
    onMeasure
  }: {
    node: LayoutedModuleNode;
    axis?: RackAxis;
    selected?: boolean;
    unlocked?: boolean;
    connectable?: boolean;
    insertScrub?: number;
    impactSeq?: number;
    onMeasure?: (id: string, measurements: NodeMeasurements) => void;
  } = $props();

  let nodeEl = $state<HTMLElement | null>(null);
  let chassisEl = $state<HTMLElement | null>(null);
  let stage1El = $state<HTMLElement | null>(null);
  let platformEl = $state<HTMLElement | null>(null);
  let animState = $state<'idle' | 'opening' | 'closing'>('idle');
  let unlockPhase = $state<'idle' | 'warming' | 'revealing'>('idle');
  let unlockSeq = $state(0);
  let prevUnlocked = untrack(() => unlocked);
  let activeAnimations: Animation[] = [];
  let animRunId = 0;
  let lastImpactSeq = 0;
  let kickAnimation: Animation | null = null;
  let rumbleAnimation: Animation | null = null;
  let unlockPhaseTimer: ReturnType<typeof setTimeout> | null = null;
  let frameTrackTimer: ReturnType<typeof setTimeout> | null = null;
  let trackFrames = $state(false);

  const isVertical = $derived(axis === 'y');
  const isPoweredVisual = $derived(unlocked && unlockPhase !== 'warming');
  const ledPhase = $derived<'off' | 'warming' | 'igniting' | 'on'>(
    unlockPhase === 'warming'
      ? 'warming'
      : unlockPhase === 'revealing'
        ? 'igniting'
        : isPoweredVisual
          ? 'on'
          : 'off'
  );

  const chassisGlow = $derived.by(() => {
    const scrub = Math.max(0, Math.min(1, insertScrub));
    if (!selected && scrub <= 0.01) return undefined;
    const strength = selected ? Math.max(0.4, scrub) : scrub;
    const ringMix = Math.round((0.4 + strength * 0.55) * 100);
    const ringWidth = (2.5 + strength * 3.5).toFixed(1);
    const innerBlur = Math.round(18 + strength * 18);
    const outerBlur = Math.round(32 + strength * 22);
    const innerAlpha = Math.round((0.3 + strength * 0.45) * 100);
    const outerAlpha = Math.round((0.2 + strength * 0.4) * 100);
    return `0 0 0 ${ringWidth}px color-mix(in srgb, var(--color-primary) ${ringMix}%, var(--color-glow-brass)), 0 0 ${innerBlur}px color-mix(in srgb, var(--color-glow-brass) ${innerAlpha}%, transparent), 0 0 ${outerBlur}px color-mix(in srgb, var(--color-primary) ${outerAlpha}%, transparent)`;
  });

  function cancelActiveAnimations() {
    for (const anim of activeAnimations) {
      anim.cancel();
    }
    activeAnimations = [];
    if (unlockPhaseTimer !== null) {
      clearTimeout(unlockPhaseTimer);
      unlockPhaseTimer = null;
    }
    if (frameTrackTimer !== null) {
      clearTimeout(frameTrackTimer);
      frameTrackTimer = null;
    }
    rumbleAnimation?.cancel();
    rumbleAnimation = null;
  }

  function runPlatformAnimation(opening: boolean) {
    cancelActiveAnimations();

    if (
      !stage1El ||
      !platformEl ||
      typeof stage1El.animate !== 'function' ||
      typeof platformEl.animate !== 'function'
    ) {
      animState = 'idle';
      unlockPhase = 'idle';
      return;
    }

    const reducedMotion = prefersReducedMotion();
    const duration = reducedMotion ? 2 : opening ? OPEN_TOTAL_MS : CLOSE_TOTAL_MS;

    const stage1Frames = opening
      ? buildOpenKeyframes('calc(-100% + 7px)', 'calc(-100% + 16px)', OPEN_STAGE1_SLIDE_MS, -1.5)
      : buildCloseKeyframes('calc(-100% + 7px)', 'calc(-100% + 15px)', CLOSE_STAGE1_DELAY_MS);
    const stage2Frames = opening
      ? buildOpenKeyframes('calc(-100% + 13px)', 'calc(-100% + 22px)', OPEN_STAGE2_SLIDE_MS, 2)
      : buildCloseKeyframes('calc(-100% + 13px)', 'calc(-100% + 21px)', 0);

    const runId = ++animRunId;
    animState = opening ? 'opening' : 'closing';

    if (opening && !reducedMotion) {
      trackFrames = false;
      frameTrackTimer = setTimeout(() => {
        if (runId !== animRunId) return;
        frameTrackTimer = null;
        trackFrames = true;
      }, OPEN_DELAY_MS);
    } else {
      trackFrames = true;
    }

    if (opening && !reducedMotion) {
      unlockSeq += 1;
      unlockPhase = 'warming';
      unlockPhaseTimer = setTimeout(() => {
        if (runId !== animRunId) return;
        unlockPhaseTimer = null;
        unlockPhase = 'revealing';
      }, POWER_ON_DELAY_MS);

      if (chassisEl && typeof chassisEl.animate === 'function') {
        rumbleAnimation = chassisEl.animate(CHASSIS_RUMBLE_KEYFRAMES, CHASSIS_RUMBLE_OPTIONS);
      }
    } else {
      unlockPhase = 'idle';
    }

    const stage1Anim = stage1El.animate(stage1Frames, { duration, fill: 'forwards' });
    const stage2Anim = platformEl.animate(stage2Frames, { duration, fill: 'forwards' });
    activeAnimations = [stage1Anim, stage2Anim];

    stage2Anim.onfinish = () => {
      if (runId !== animRunId) return;
      animState = 'idle';
      unlockPhase = 'idle';
      trackFrames = false;
      cancelActiveAnimations();
    };
  }

  function runChassisKick() {
    if (!chassisEl || typeof chassisEl.animate !== 'function') return;
    if (prefersReducedMotion()) return;

    kickAnimation?.cancel();
    kickAnimation = chassisEl.animate(buildChassisKickKeyframes(isVertical), {
      duration: KICK_DURATION_MS
    });
  }

  $effect(() => {
    const currentUnlocked = unlocked;
    if (currentUnlocked !== prevUnlocked) {
      prevUnlocked = currentUnlocked;
      untrack(() => runPlatformAnimation(currentUnlocked));
    }
  });

  $effect(() => {
    if (impactSeq > lastImpactSeq) {
      lastImpactSeq = impactSeq;
      untrack(() => runChassisKick());
    }
  });

  onDestroy(() => {
    animRunId++;
    cancelActiveAnimations();
    kickAnimation?.cancel();
  });

  function measure() {
    if (!nodeEl || !chassisEl) return;
    const width = nodeEl.offsetWidth;
    const chassisHeight = chassisEl.offsetHeight;
    const nodeRect = nodeEl.getBoundingClientRect();
    const platformRect = platformEl?.getBoundingClientRect();
    const platformBottom = platformRect
      ? platformRect.bottom - nodeRect.top
      : chassisHeight;

    onMeasure?.(node.id, { width, chassisHeight, platformBottom });
  }

  $effect(() => {
    const el = nodeEl;
    const chassis = chassisEl;
    const platform = platformEl;
    if (!el) return;

    const observer = new ResizeObserver(() => {
      measure();
    });
    observer.observe(el);
    if (chassis) observer.observe(chassis);
    if (platform) observer.observe(platform);
    return () => observer.disconnect();
  });

  $effect(() => {
    const vertical = axis === 'y';
    let shouldTrackFrames = false;
    if (vertical) {
      void unlocked;
      shouldTrackFrames = animState !== 'idle' && trackFrames;
    }

    untrack(() => measure());

    if (!shouldTrackFrames) return;
    let rafId = 0;
    const tick = () => {
      measure();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  });
</script>

{#snippet inputJack(style: string, positionClass: string)}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="absolute pointer-events-auto cursor-default z-10 {positionClass}"
    {style}
    onpointerdown={(e) => e.stopPropagation()}
  >
    <JackHalo
      active={connectable}
      charge={insertScrub}
      class="absolute inset-0 pointer-events-none"
    />
    <TsJack class="relative" />
  </div>
{/snippet}

<div
  bind:this={nodeEl}
  class="relative select-none flex flex-col pointer-events-none"
  style:width="{isVertical ? MOBILE_CARD_WIDTH : DESKTOP_CARD_WIDTH}px"
>
  <div
    bind:this={chassisEl}
    data-module-node
    class="pointer-events-auto relative z-30 rounded-3xl border-2 text-text-primary flex items-center transition-[background-color,border-color,box-shadow] duration-500 {isPoweredVisual
      ? 'chassis-powered bg-surface border-primary/45 dark:border-primary/50 shadow-md'
      : unlockPhase === 'warming'
        ? 'chassis-dormant chassis-warming bg-base-200 dark:bg-slate-900/90 border-amber-400/75 dark:border-amber-400/70 shadow-sm'
        : 'chassis-dormant bg-base-200 dark:bg-slate-900/90 border-slate-300/80 dark:border-slate-700/80 shadow-sm'}"
    class:px-12={!isVertical}
    class:py-7={!isVertical}
    class:px-8={isVertical}
    class:py-6={isVertical}
    style:box-shadow={chassisGlow}
  >
    {#if !isVertical}
      {@render inputJack('', 'left-0 top-1/2 -translate-x-full -translate-y-1/2')}
    {/if}

    <ModuleUnlockEffects active={animState === 'opening'} seq={unlockSeq} />

    <ModulePowerLed phase={ledPhase} class="absolute right-5 top-1/2 -translate-y-1/2" />

    {#if unlocked}
      <a
        href={node.href}
        draggable="false"
        class="font-bold hover:underline tracking-tight"
        class:text-xl={isVertical}
        class:pl-8={isVertical}
        class:text-2xl={!isVertical}
      >
        {node.title}
      </a>
    {:else}
      <span
        aria-disabled="true"
        class="font-bold tracking-tight text-text-secondary cursor-not-allowed opacity-60"
        class:text-xl={isVertical}
        class:pl-8={isVertical}
        class:text-2xl={!isVertical}
      >
        {node.title}
      </span>
    {/if}
  </div>

  <div
    class="relative z-10 -mt-3 pt-3 pointer-events-none"
    style="clip-path: inset(0 -180px -200px -180px);"
  >
    <div
      bind:this={stage1El}
      class="stage-1 absolute top-3 left-3 right-3 h-12 z-10 rounded-b-xl border-x-2 border-b-2 border-slate-300 dark:border-slate-600 bg-base-300 dark:bg-slate-800"
      class:stage-open={unlocked}
      class:stage-closed={!unlocked}
      aria-hidden="true"
    ></div>

    <div
      bind:this={platformEl}
      data-module-node
      class="stage-2 pointer-events-auto relative z-20 mx-5 rounded-b-xl border-x-2 border-b-2 border-slate-300 dark:border-slate-600 bg-base-200 dark:bg-slate-900 shadow-sm"
      class:stage-open={unlocked}
      class:stage-closed={!unlocked}
    >
      <div class="px-3.5 py-2.5 min-h-[3.75rem] flex items-center">
        <p class="m-0 text-sm text-text-secondary leading-snug" aria-hidden={!unlocked}>
          {node.description ?? 'TODO'}
        </p>
      </div>

      <div
        class="h-3 bg-base-300 dark:bg-slate-700 border-t-2 border-slate-300 dark:border-slate-600 rounded-b-[10px] flex items-center justify-between px-3"
        aria-hidden="true"
      >
        <div class="w-2.5 h-1 bg-slate-400 dark:bg-slate-500"></div>
        <div class="w-2.5 h-1 bg-slate-400 dark:bg-slate-500"></div>
      </div>

      {#if isVertical}
        {@render inputJack(
          `left: ${MOBILE_HANDLE_OFFSET_X - PLATFORM_INSET_X}px; bottom: -2px; transform: translate(-100%, 50%) rotate(-90deg); transform-origin: 100% 50%;`,
          ''
        )}
      {/if}
    </div>
  </div>
</div>

<style>
  .stage-1,
  .stage-2 {
    will-change: transform;
  }

  .stage-1.stage-closed {
    transform: translateY(calc(-100% + 7px));
  }

  .stage-1.stage-open {
    transform: translateY(0);
  }

  .stage-2.stage-closed {
    transform: translateY(calc(-100% + 13px));
  }

  .stage-2.stage-open {
    transform: translateY(0);
  }
</style>
