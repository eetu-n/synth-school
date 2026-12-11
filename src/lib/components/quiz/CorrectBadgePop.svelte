<script module lang="ts">
    interface BadgeTick {
        angle: number;
        len: number;
        dist: number;
        dur: number;
        delay: number;
        gold: boolean;
    }

    function randomRange(min: number, max: number): number {
        return min + Math.random() * (max - min);
    }

    function generateBadgeTicks(count = 5): BadgeTick[] {
        const binWidth = 360 / count;
        const offset = randomRange(0, 360);
        return Array.from({ length: count }, (_, i) => ({
            angle: Number(((offset + (i + randomRange(0.2, 0.8)) * binWidth) % 360).toFixed(1)),
            len: Number(randomRange(4, 6.5).toFixed(1)),
            dist: Math.round(randomRange(14, 21)),
            dur: Math.round(randomRange(340, 440)),
            delay: Math.round(randomRange(0, 45)),
            gold: i % 2 === 0
        }));
    }
</script>

<script lang="ts">
    let {
        active = false,
        seq = 0
    }: {
        active?: boolean;
        seq?: number;
    } = $props();

    const ticks = $derived.by(() => {
        if (!active || seq <= 0) return [];
        return generateBadgeTicks();
    });
</script>

{#key active ? seq : 0}
    <svg
        class="w-3.5 h-3.5 text-white {active && seq > 0 ? 'badge-check-pop' : ''}"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
    >
        <path
            pathLength="1"
            class={active && seq > 0 ? "badge-check-draw" : undefined}
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="4"
            d="M5 13l4 4L19 7"
        />
    </svg>
{/key}

{#if active && seq > 0}
    {#key seq}
        <svg
            class="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
            viewBox="-12 -12 24 24"
            aria-hidden="true"
        >
            <circle
                cx="0"
                cy="0"
                r="10"
                fill="none"
                stroke="var(--color-success)"
                stroke-width="2.5"
                class="badge-ring"
            />

            {#each ticks as tick, idx (idx)}
                <g transform="rotate({tick.angle})">
                    <rect
                        x="10"
                        y="-1.1"
                        width={tick.len}
                        height="2.2"
                        rx="1.1"
                        fill={tick.gold ? "var(--color-glow-gold)" : "var(--color-accent)"}
                        class="badge-tick"
                        style="--tick-dist: {tick.dist}px; animation-duration: {tick.dur}ms; animation-delay: {tick.delay}ms;"
                    />
                </g>
            {/each}
        </svg>
    {/key}
{/if}

<style>
    .badge-check-pop {
        animation: badge-check-pop 280ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }

    .badge-check-draw {
        stroke-dasharray: 1;
        stroke-dashoffset: 1;
        animation: badge-check-draw 240ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }

    .badge-ring {
        animation: badge-ring-expand 420ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
        transform-origin: 0px 0px;
    }

    .badge-tick {
        animation-name: badge-tick-burst;
        animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
        animation-fill-mode: both;
        transform-box: fill-box;
        transform-origin: right center;
    }

    @keyframes badge-check-pop {
        0% {
            transform: scale(0.7);
        }
        55% {
            transform: scale(1.18);
        }
        100% {
            transform: scale(1);
        }
    }

    @keyframes badge-check-draw {
        0% {
            stroke-dashoffset: 1;
        }
        100% {
            stroke-dashoffset: 0;
        }
    }

    @keyframes badge-ring-expand {
        0% {
            transform: scale(0.9);
            opacity: 0.85;
        }
        100% {
            transform: scale(2.1);
            opacity: 0;
        }
    }

    @keyframes badge-tick-burst {
        0% {
            transform: translateX(0) scaleX(0.4);
            opacity: 0;
        }
        20% {
            opacity: 1;
        }
        100% {
            transform: translateX(var(--tick-dist)) scaleX(0.3);
            opacity: 0;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .badge-check-pop,
        .badge-check-draw {
            animation: none;
            stroke-dashoffset: 0;
        }

        .badge-ring,
        .badge-tick {
            animation: none;
            opacity: 0;
        }
    }
</style>
