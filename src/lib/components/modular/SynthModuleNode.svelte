<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import {
    DESKTOP_CARD_WIDTH,
    MOBILE_CARD_WIDTH,
    MOBILE_HANDLE_OFFSET_X
  } from '$lib/modular/geometry';
  import type {
    LayoutedModuleNode,
    NodeMeasurements,
    RackAxis
  } from '$lib/modular/types';
  import TsJack from './TsJack.svelte';

  const PLATFORM_INSET_X = 22; // mx-5 (20px) + border-x-2 (2px)

  const OPEN_UNLATCH_MS = 300;
  const OPEN_PAUSE_MS = 200;
  const OPEN_STAGE1_SLIDE_MS = 300;
  const OPEN_STAGE2_SLIDE_MS = 500;
  const OPEN_RECOIL_MS = 150;

  const CLOSE_STAGE1_DELAY_MS = 65;
  const CLOSE_SLIDE_MS = 320;
  const CLOSE_PAUSE_MS = 42;
  const CLOSE_SNAP_MS = 58;

  const OPEN_PAUSE_END_MS = OPEN_UNLATCH_MS + OPEN_PAUSE_MS;
  const OPEN_TOTAL_MS = Math.max(
    1,
    OPEN_PAUSE_END_MS + Math.max(OPEN_STAGE1_SLIDE_MS, OPEN_STAGE2_SLIDE_MS) + OPEN_RECOIL_MS
  );
  const CLOSE_TOTAL_MS = Math.max(1, CLOSE_SLIDE_MS + CLOSE_PAUSE_MS + CLOSE_SNAP_MS);

  function buildOpenKeyframes(
    closedY: string,
    unlatchY: string,
    slideMs: number,
    recoilOffsetPx: number
  ): Keyframe[] {
    const frames: Keyframe[] = [
      {
        transform: `translateY(${closedY})`,
        offset: 0,
        easing: OPEN_UNLATCH_MS > 0 ? 'cubic-bezier(0.2, 0.9, 0.3, 1)' : 'linear'
      }
    ];

    if (OPEN_UNLATCH_MS > 0) {
      frames.push({
        transform: `translateY(${unlatchY})`,
        offset: OPEN_UNLATCH_MS / OPEN_TOTAL_MS,
        easing: 'linear'
      });
    }

    if (OPEN_PAUSE_MS > 0) {
      frames.push({
        transform: `translateY(${unlatchY})`,
        offset: OPEN_PAUSE_END_MS / OPEN_TOTAL_MS,
        easing: 'linear'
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

  function buildCloseKeyframes(closedY: string, pauseY: string, delayMs: number): Keyframe[] {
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

  let {
    node,
    axis = 'x',
    selected = false,
    unlocked = true,
    connectable = false,
    onMeasure
  }: {
    node: LayoutedModuleNode;
    axis?: RackAxis;
    selected?: boolean;
    unlocked?: boolean;
    connectable?: boolean;
    onMeasure?: (id: string, measurements: NodeMeasurements) => void;
  } = $props();

  let nodeEl = $state<HTMLElement | null>(null);
  let chassisEl = $state<HTMLElement | null>(null);
  let stage1El = $state<HTMLElement | null>(null);
  let platformEl = $state<HTMLElement | null>(null);
  let animState = $state<'idle' | 'opening' | 'closing'>('idle');
  let prevUnlocked = untrack(() => unlocked);
  let activeAnimations: Animation[] = [];
  let animRunId = 0;

  const isVertical = $derived(axis === 'y');

  function cancelActiveAnimations() {
    for (const anim of activeAnimations) {
      anim.cancel();
    }
    activeAnimations = [];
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
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reducedMotion ? 2 : opening ? OPEN_TOTAL_MS : CLOSE_TOTAL_MS;

    const stage1Frames = opening
      ? buildOpenKeyframes('calc(-100% + 7px)', 'calc(-100% + 16px)', OPEN_STAGE1_SLIDE_MS, -1.5)
      : buildCloseKeyframes('calc(-100% + 7px)', 'calc(-100% + 15px)', CLOSE_STAGE1_DELAY_MS);
    const stage2Frames = opening
      ? buildOpenKeyframes('calc(-100% + 13px)', 'calc(-100% + 22px)', OPEN_STAGE2_SLIDE_MS, 2)
      : buildCloseKeyframes('calc(-100% + 13px)', 'calc(-100% + 21px)', 0);

    const runId = ++animRunId;
    animState = opening ? 'opening' : 'closing';

    const stage1Anim = stage1El.animate(stage1Frames, { duration, fill: 'forwards' });
    const stage2Anim = platformEl.animate(stage2Frames, { duration, fill: 'forwards' });
    activeAnimations = [stage1Anim, stage2Anim];

    stage2Anim.onfinish = () => {
      if (runId !== animRunId) return;
      animState = 'idle';
      cancelActiveAnimations();
    };
  }

  $effect(() => {
    const currentUnlocked = unlocked;
    if (currentUnlocked !== prevUnlocked) {
      prevUnlocked = currentUnlocked;
      untrack(() => runPlatformAnimation(currentUnlocked));
    }
  });

  onDestroy(() => {
    animRunId++;
    cancelActiveAnimations();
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
      shouldTrackFrames = animState !== 'idle';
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
    <TsJack showHalo={connectable} />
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
    class="pointer-events-auto relative z-30 rounded-3xl border-2 border-border bg-surface text-text-primary shadow-md flex items-center"
    class:px-12={!isVertical}
    class:py-7={!isVertical}
    class:px-8={isVertical}
    class:py-6={isVertical}
    class:ring-4={selected}
    class:ring-primary={selected}
  >
    {#if !isVertical}
      {@render inputJack('', 'left-0 top-1/2 -translate-x-full -translate-y-1/2')}
    {/if}

    {#if unlocked}
      <a
        href={node.href}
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
    style="clip-path: inset(0 -80px -100px -80px);"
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
