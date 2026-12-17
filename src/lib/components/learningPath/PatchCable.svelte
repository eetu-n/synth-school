<svelte:options namespace="svg" />

<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import {
    CableSpringAnimation,
    computeCableVisuals,
    dirToAngleDeg,
    type CableVisuals
  } from '$lib/learningPath/cableGeometry';
  import type { Port, Vec2 } from '$lib/learningPath/types';
  import TsPlug from './TsPlug.svelte';
  import { prefersReducedMotion } from '$lib/utils/reducedMotion';

  let {
    sourcePort,
    targetPos,
    targetDir,
    color = 'var(--color-primary)',
    slack = 1.0,
    dragging = false,
    scrub = 1,
    impactSeq = 0,
    overrideVisuals,
    cableOpacity = 1,
    targetId,
    onStartReconnect,
    onDisconnect
  }: {
    sourcePort: Port;
    targetPos: Vec2;
    targetDir: Vec2;
    color?: string;
    slack?: number;
    dragging?: boolean;
    scrub?: number;
    impactSeq?: number;
    overrideVisuals?: CableVisuals;
    cableOpacity?: number;
    targetId?: string;
    onStartReconnect?: (targetId: string, event: PointerEvent) => void;
    onDisconnect?: (targetId: string) => void;
  } = $props();

  let dynamicOffset = $state<Vec2>({ x: 0, y: 0 });
  const springAnim = new CableSpringAnimation((d) => {
    dynamicOffset = d;
  });

  const SEAT_IMPULSE_AXIAL = 7;
  const SEAT_IMPULSE_LATERAL = 5.5;
  const SURGE_GLOW_WIDTH = 22;
  const SURGE_CORE_WIDTH = 6.5;

  let surgeKey = $state(0);
  let lastImpactSeq = 0;

  $effect(() => {
    if (overrideVisuals) return;
    springAnim.trackEndpoints(sourcePort.pos.x, sourcePort.pos.y, targetPos.x, targetPos.y);
  });

  $effect(() => {
    if (!dragging && impactSeq > lastImpactSeq) {
      lastImpactSeq = impactSeq;
      untrack(() => {
        surgeKey += 1;
        if (prefersReducedMotion()) return;
        springAnim.applyImpulse2D(
          -targetDir.x * SEAT_IMPULSE_AXIAL + targetDir.y * SEAT_IMPULSE_LATERAL,
          -targetDir.y * SEAT_IMPULSE_AXIAL - targetDir.x * SEAT_IMPULSE_LATERAL
        );
      });
    }
  });

  onDestroy(() => {
    springAnim.destroy();
  });

  let isHovered = $state(false);
  let lastHoverTime = 0;

  const ENTER_STRUM_IMPULSE = 6;
  const MOVE_STRUM_MIN_SPEED = 1.5;

  function strumCable(event: PointerEvent, mode: 'enter' | 'move') {
    const dx = targetPos.x - sourcePort.pos.x;
    const dy = targetPos.y - sourcePort.pos.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist;
    const ny = dx / dist;

    const mx = event.movementX;
    const my = event.movementY;
    const speed = Math.hypot(mx, my);

    if (mode === 'move' && speed < MOVE_STRUM_MIN_SPEED) return;

    let rawIx: number;
    let rawIy: number;

    if (mode === 'enter' && speed < ENTER_STRUM_IMPULSE) {
      const proj = mx * nx + my * ny;
      const sign = proj !== 0 ? Math.sign(proj) : Math.random() > 0.5 ? 1 : -1;
      rawIx = nx * sign * ENTER_STRUM_IMPULSE;
      rawIy = ny * sign * ENTER_STRUM_IMPULSE;
    } else {
      const proj = mx * nx + my * ny;
      rawIx = nx * proj + mx * 0.3;
      rawIy = ny * proj + my * 0.3;
    }

    const mag = Math.hypot(rawIx, rawIy);
    if (mag < 0.01) return;
    const clamped = Math.min(9, Math.max(2.5, mag * 0.5));
    springAnim.applyImpulse2D((rawIx / mag) * clamped, (rawIy / mag) * clamped);
  }

  function handleCablePointerEnter(event: PointerEvent) {
    isHovered = true;
    strumCable(event, 'enter');
  }

  function handleCablePointerMove(event: PointerEvent) {
    const now = performance.now();
    if (now - lastHoverTime < 40) return;
    lastHoverTime = now;
    strumCable(event, 'move');
  }

  function handleCablePointerLeave() {
    isHovered = false;
  }

  function handleReconnectKeydown(event: KeyboardEvent) {
    if (!targetId) return;
    if (
      event.key === 'Enter' ||
      event.key === ' ' ||
      event.key === 'Backspace' ||
      event.key === 'Delete'
    ) {
      event.preventDefault();
      onDisconnect?.(targetId);
    }
  }

  const hovered = $derived(!dragging && isHovered);
  const coreWidth = $derived(hovered ? 10.5 : 8.5);
  const outlineWidth = $derived(coreWidth + 3.5);

  const sourceAngleDeg = $derived(dirToAngleDeg(sourcePort.dir));

  const visuals = $derived(
    overrideVisuals ??
      computeCableVisuals(sourcePort, targetPos, targetDir, {
        scrub,
        slack,
        dynamicOffset
      })
  );
</script>

{#if visuals.path}
  <g class="patch-cable select-none pointer-events-none" role="group">
    <g opacity={cableOpacity < 1 ? cableOpacity : undefined}>
      <!-- Pin-anchored perspective shadow -->
      <path
        d={visuals.shadowPath}
        fill="none"
        stroke="rgba(0, 0, 0, 0.13)"
        stroke-width="12"
        stroke-linecap="round"
      />

      <!-- Outer dark casing outline -->
      <path
        d={visuals.path}
        fill="none"
        stroke="#1e293b"
        stroke-width={outlineWidth}
        stroke-linecap="round"
        class={!dragging ? 'transition-[stroke-width] duration-150' : undefined}
      />

      <!-- Main colored cable core -->
      <path
        d={visuals.path}
        fill="none"
        stroke={color}
        stroke-width={coreWidth}
        stroke-linecap="round"
        class={!dragging
          ? `transition-[stroke-width,filter] duration-150 ${hovered ? 'brightness-125' : ''}`
          : undefined}
      />

      <!-- Cylindrical specular highlight -->
      <path
        d={visuals.highlightPath}
        fill="none"
        stroke="rgba(255, 255, 255, 0.32)"
        stroke-width="2"
        stroke-linecap="round"
      />

      <!-- Energy surge pulse traveling source -> target upon seating -->
      {#key surgeKey}
        {#if surgeKey > 0 && !dragging}
          <path
            d={visuals.path}
            pathLength={1}
            fill="none"
            stroke={color}
            stroke-width={SURGE_GLOW_WIDTH}
            stroke-linecap="round"
            stroke-dasharray="0.24 1.3"
            class="cable-surge-glow"
          />
          <path
            d={visuals.path}
            pathLength={1}
            fill="none"
            stroke="var(--color-glow-cream)"
            stroke-width={SURGE_CORE_WIDTH}
            stroke-linecap="round"
            stroke-dasharray="0.18 1.3"
            class="cable-surge-core"
          />
        {/if}
      {/key}

      <!-- Transparent hit area for hover strumming interaction -->
      {#if !dragging}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <path
          d={visuals.path}
          fill="none"
          stroke="transparent"
          stroke-width="32"
          class="pointer-events-auto cursor-pointer"
          onpointerenter={handleCablePointerEnter}
          onpointermove={handleCablePointerMove}
          onpointerleave={handleCablePointerLeave}
        />
      {/if}

      <!-- Output connector on source module (rendered in front of cable) -->
      <g transform="translate({sourcePort.pos.x}, {sourcePort.pos.y}) rotate({sourceAngleDeg})">
        <rect
          x="-7.5"
          y="-11"
          width="15"
          height="22"
          rx="4"
          fill="#334155"
          stroke="#1e293b"
          stroke-width="2"
        />
      </g>
    </g>

    <!-- TS plug at target end (rendered after cable so cable end tucks into rubber boot) -->
    <g transform="translate({visuals.plugPose.tip.x}, {visuals.plugPose.tip.y})">
      <TsPlug
        {color}
        insertion={visuals.plugPose.insertion}
        angle={visuals.plugPose.angleDeg}
        animate={!dragging}
        {impactSeq}
      />
    </g>
  </g>

  <!-- Interactive anchor at target jack allowing disconnection or reconnection -->
  {#if !dragging && targetId}
    <circle
      cx={targetPos.x + targetDir.x * 20}
      cy={targetPos.y + targetDir.y * 20}
      r="40"
      fill="transparent"
      class="pointer-events-auto touch-none cursor-grab active:cursor-grabbing"
      onpointerdown={(e) => onStartReconnect?.(targetId, e)}
      onkeydown={handleReconnectKeydown}
      role="button"
      tabindex="0"
      aria-label="Disconnect or re-patch cable"
    />
  {/if}
{/if}

<style>
  .cable-surge-glow {
    animation: cable-surge 680ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }

  .cable-surge-core {
    animation: cable-surge-core 680ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }

  @keyframes cable-surge {
    0% {
      stroke-dashoffset: 0.24;
      opacity: 0;
    }
    18% {
      opacity: 0.55;
    }
    85% {
      opacity: 0.42;
    }
    100% {
      stroke-dashoffset: -1.1;
      opacity: 0;
    }
  }

  @keyframes cable-surge-core {
    0% {
      stroke-dashoffset: 0.24;
      opacity: 0;
    }
    18% {
      opacity: 0.95;
    }
    85% {
      opacity: 0.75;
    }
    100% {
      stroke-dashoffset: -1.1;
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .cable-surge-glow,
    .cable-surge-core {
      animation: none;
      opacity: 0;
    }
  }
</style>
