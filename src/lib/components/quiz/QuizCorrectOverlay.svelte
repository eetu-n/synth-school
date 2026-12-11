<script module lang="ts">
    type ConfettiShape = "ribbon" | "square" | "dot";
    type ConfettiTone = "gold" | "accent" | "success";

    interface ConfettiPiece {
        dx: number;
        peakY: number;
        endY: number;
        rot: number;
        flip: number;
        w: number;
        h: number;
        delay: number;
        dur: number;
        shape: ConfettiShape;
        tone: ConfettiTone;
    }

    const CONFETTI_SHAPES: readonly ConfettiShape[] = ["ribbon", "square", "dot"];
    const CONFETTI_TONES: readonly ConfettiTone[] = ["gold", "accent", "success"];

    function randomRange(min: number, max: number): number {
        return min + Math.random() * (max - min);
    }

    function generateConfetti(completed: boolean): ConfettiPiece[] {
        const count = completed ? 64 : 42;
        const perSide = Math.ceil(count / 2);
        const minSpread = completed ? 28 : 22;
        const maxSpread = completed ? 330 : 250;
        const minPeak = completed ? 85 : 65;
        const maxPeak = completed ? 240 : 185;
        const minDrop = completed ? 160 : 130;
        const maxDrop = completed ? 300 : 240;
        const minDur = completed ? 920 : 820;
        const maxDur = completed ? 1360 : 1180;

        return Array.from({ length: count }, (_, i) => {
            const side = i % 2 === 0 ? -1 : 1;
            const binIndex = Math.floor(i / 2);
            const frac = (binIndex + randomRange(0.15, 0.85)) / perSide;
            const dx = side * (minSpread + frac * (maxSpread - minSpread));
            const peakY = -randomRange(minPeak, maxPeak);
            const endY = peakY + randomRange(minDrop, maxDrop);
            const shape = CONFETTI_SHAPES[i % CONFETTI_SHAPES.length];

            let w = 0;
            let h = 0;
            if (shape === "ribbon") {
                w = randomRange(10, 15);
                h = randomRange(5, 7);
            } else if (shape === "square") {
                w = randomRange(7, 10);
                h = w;
            } else {
                w = randomRange(6.5, 8.5);
                h = w;
            }

            return {
                dx: Number(dx.toFixed(1)),
                peakY: Number(peakY.toFixed(1)),
                endY: Number(endY.toFixed(1)),
                rot: Math.round(randomRange(-480, 480)),
                flip: Math.round(randomRange(260, 760)),
                w: Number(w.toFixed(1)),
                h: Number(h.toFixed(1)),
                delay: Math.round(randomRange(0, 110)),
                dur: Math.round(randomRange(minDur, maxDur)),
                shape,
                tone: CONFETTI_TONES[i % CONFETTI_TONES.length]
            };
        });
    }
</script>

<script lang="ts">
    let {
        seq = 0,
        completed = false
    }: {
        seq?: number;
        completed?: boolean;
    } = $props();

    const pieces = $derived.by(() => {
        if (seq <= 0) return [];
        return generateConfetti(completed);
    });
</script>

{#if seq > 0}
    {#key seq}
        <div class="fixed inset-0 pointer-events-none z-50 overflow-hidden" aria-hidden="true">
            <div class="absolute left-1/2 top-[46%]" style="perspective: 400px;">
                {#each pieces as piece, idx (idx)}
                    <span
                        class="confetti-x absolute left-0 top-0"
                        style="--dx: {piece.dx}px; animation-duration: {piece.dur}ms; animation-delay: {piece.delay}ms;"
                    >
                        <span
                            class="confetti-piece block {piece.shape === 'dot'
                                ? 'rounded-full'
                                : 'rounded-[1.5px]'} {piece.tone === 'gold'
                                ? 'confetti-gold'
                                : piece.tone === 'accent'
                                  ? 'confetti-accent'
                                  : 'confetti-success'}"
                            style="width: {piece.w}px; height: {piece.h}px; --peak-y: {piece.peakY}px; --end-y: {piece.endY}px; --rot: {piece.rot}deg; --flip: {piece.flip}deg; animation-duration: {piece.dur}ms; animation-delay: {piece.delay}ms;"
                        ></span>
                    </span>
                {/each}
            </div>
        </div>
    {/key}
{/if}

<style>
    .confetti-x {
        animation-name: quiz-confetti-x;
        animation-timing-function: cubic-bezier(0.12, 0.85, 0.25, 1);
        animation-fill-mode: both;
    }

    .confetti-piece {
        animation-name: quiz-confetti-y;
        animation-fill-mode: both;
        transform-origin: center;
    }

    .confetti-gold {
        background-color: var(--color-glow-gold);
        box-shadow: 0 0 6px color-mix(in srgb, var(--color-glow-gold) 45%, transparent);
    }

    .confetti-accent {
        background-color: var(--color-accent);
        box-shadow: 0 0 6px color-mix(in srgb, var(--color-accent) 45%, transparent);
    }

    .confetti-success {
        background-color: var(--color-success);
        box-shadow: 0 0 6px color-mix(in srgb, var(--color-success) 45%, transparent);
    }

    @keyframes quiz-confetti-x {
        0% {
            transform: translateX(0);
        }
        100% {
            transform: translateX(var(--dx));
        }
    }

    @keyframes quiz-confetti-y {
        0% {
            transform: translateY(0) rotate(0deg) rotateX(0deg) scale(0.5);
            opacity: 0;
            animation-timing-function: cubic-bezier(0.15, 0.85, 0.35, 1);
        }
        10% {
            opacity: 1;
        }
        38% {
            transform: translateY(var(--peak-y)) rotate(calc(var(--rot) * 0.45))
                rotateX(calc(var(--flip) * 0.45)) scale(1);
            opacity: 1;
            animation-timing-function: cubic-bezier(0.45, 0.05, 0.85, 0.65);
        }
        80% {
            opacity: 0.9;
        }
        100% {
            transform: translateY(var(--end-y)) rotate(var(--rot)) rotateX(var(--flip))
                scale(0.8);
            opacity: 0;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .confetti-x,
        .confetti-piece {
            animation: none;
            opacity: 0;
        }
    }
</style>
