<svelte:options namespace="svg" />

<script lang="ts">
  import { untrack } from 'svelte';
  import { PLUG_LENGTH, PLUG_SHAFT_LENGTH } from '$lib/learningPath/geometry';
  import { prefersReducedMotion } from '$lib/utils/reducedMotion';

  let {
    color = 'var(--color-primary)',
    insertion = 0,
    angle = 0,
    animate = true,
    impactSeq = 0,
    class: className = ''
  }: {
    color?: string;
    insertion?: number;
    angle?: number;
    animate?: boolean;
    impactSeq?: number;
    class?: string;
  } = $props();

  const uid = $props.id();
  const clipId = `plug-clip-${uid}`;

  const KICK_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const KICK_FRAMES: Keyframe[] = [
    { transform: 'translateX(0)', offset: 0, easing: KICK_EASING },
    { transform: 'translateX(4.5px)', offset: 0.4, easing: KICK_EASING },
    { transform: 'translateX(-1.5px)', offset: 0.75, easing: KICK_EASING },
    { transform: 'translateX(0)', offset: 1 }
  ];
  const KICK_DURATION_MS = 280;

  let kickEl = $state<SVGGElement | null>(null);
  let lastImpactSeq = 0;

  const p = $derived(Math.max(0, Math.min(1, insertion)));
  const slideX = $derived(PLUG_SHAFT_LENGTH * p);
  const isFullyInserted = $derived(p >= 0.98);

  $effect(() => {
    if (animate && isFullyInserted && impactSeq > lastImpactSeq) {
      lastImpactSeq = impactSeq;
      untrack(() => kick());
    }
  });

  function kick() {
    if (prefersReducedMotion() || typeof kickEl?.animate !== 'function') return;
    kickEl.animate(KICK_FRAMES, { duration: KICK_DURATION_MS });
  }

  function replay() {
    if (animate && isFullyInserted) kick();
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<g class="select-none {className}" onclick={replay}>
  <defs>
    <!-- Clip shaft at x=1 so it slides inside the jack's bore aperture -->
    <clipPath id={clipId}>
      <rect x="-250" y="-125" width="251" height="250" />
    </clipPath>
  </defs>

  <g transform="rotate({angle})">
    <g clip-path="url(#{clipId})">
      <g transform="translate({slideX}, 0)">
        <g bind:this={kickEl}>
          <!-- Rubber strain relief boot (cable entry) -->
          <rect
            x={-PLUG_LENGTH}
            y="-6"
            width="6"
            height="12"
            rx="2"
            class="fill-slate-700 stroke-slate-900 dark:fill-slate-800 dark:stroke-slate-950"
            stroke-width="1.5"
          />
          <rect
            x="-88"
            y="-9"
            width="6"
            height="18"
            rx="2"
            class="fill-slate-700 stroke-slate-900 dark:fill-slate-800 dark:stroke-slate-950"
            stroke-width="1.5"
          />

          <!-- Plug barrel / handle body -->
          <rect
            x="-82"
            y="-12.5"
            width="38"
            height="25"
            rx="4"
            fill={color}
            stroke="#1e293b"
            stroke-width="2"
          />

          <!-- Barrel top highlight -->
          <path
            d="M -78 -9 L -48 -9"
            stroke="rgba(255, 255, 255, 0.45)"
            stroke-width="2"
            stroke-linecap="round"
          />

          <!-- Barrel grip ribs -->
          <line x1="-69" y1="-7.5" x2="-69" y2="7.5" stroke="rgba(0, 0, 0, 0.25)" stroke-width="2.5" stroke-linecap="round" />
          <line x1="-59" y1="-7.5" x2="-59" y2="7.5" stroke="rgba(0, 0, 0, 0.25)" stroke-width="2.5" stroke-linecap="round" />
          <line x1="-67" y1="-7.5" x2="-67" y2="7.5" stroke="rgba(255, 255, 255, 0.25)" stroke-width="1.5" stroke-linecap="round" />
          <line x1="-57" y1="-7.5" x2="-57" y2="7.5" stroke="rgba(255, 255, 255, 0.25)" stroke-width="1.5" stroke-linecap="round" />

          <!-- Front metallic collar ring of barrel -->
          <rect
            x="-45"
            y="-10"
            width="5"
            height="20"
            rx="1.25"
            class="fill-slate-300 stroke-slate-500 dark:fill-slate-400 dark:stroke-slate-600"
            stroke-width="1.5"
          />

          <!-- Metal sleeve (shaft) -->
          <rect
            x={-PLUG_SHAFT_LENGTH}
            y="-7"
            width="20"
            height="14"
            rx="0.75"
            class="fill-slate-200 stroke-slate-400 dark:fill-slate-300 dark:stroke-slate-500"
            stroke-width="1.5"
          />
          <!-- Specular highlight on sleeve -->
          <line
            x1="-39"
            y1="-4.25"
            x2="-21"
            y2="-4.25"
            stroke="#ffffff"
            stroke-width="1.75"
            opacity="0.9"
          />

          <!-- Insulator ring (black spacer) -->
          <rect
            x="-20"
            y="-7"
            width="4.5"
            height="14"
            fill="#090d16"
          />

          <!-- Metal conductive tip with neck groove -->
          <path
            d="M -15.5 -6.75 C -13.25 -4.75 -11.75 -4.5 -9.75 -5.5 C -5.75 -7.5 -1.25 -3 0 0 C -1.25 3 -5.75 7.5 -9.75 5.5 C -11.75 4.5 -13.25 4.75 -15.5 6.75 Z"
            class="fill-slate-200 stroke-slate-400 dark:fill-slate-300 dark:stroke-slate-500"
            stroke-width="1.5"
            stroke-linejoin="round"
          />
          <!-- Specular highlight on tip -->
          <path
            d="M -10 -4 C -6.75 -5.5 -3.25 -2.5 -2.25 0"
            stroke="#ffffff"
            stroke-width="1.5"
            fill="none"
            opacity="0.9"
            stroke-linecap="round"
          />
        </g>
      </g>
    </g>
  </g>
</g>
