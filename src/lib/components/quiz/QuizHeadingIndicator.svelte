<script lang="ts">
    import CorrectBadgePop from "$lib/components/quiz/CorrectBadgePop.svelte";

    let {
        heading,
        advanceSeq = 0,
        correctSeq = 0,
        passed = false
    }: {
        heading: string;
        advanceSeq?: number;
        correctSeq?: number;
        passed?: boolean;
    } = $props();
</script>

{#if passed}
    <div class="relative inline-flex items-center gap-2 flex-shrink-0 min-h-6">
        <div
            class="relative w-5 h-5 rounded-full bg-green-500 flex items-center justify-center flex-shrink-0"
        >
            <CorrectBadgePop active={correctSeq > 0} seq={correctSeq} />
        </div>
        <div class="text-xs font-bold text-primary uppercase tracking-[0.2em] opacity-80">
            {heading}
        </div>
    </div>
{:else if advanceSeq > 0}
    {#key advanceSeq}
        <div class="relative inline-flex items-center gap-2 flex-shrink-0 min-h-6">
            <span
                class="heading-pill-flash absolute -inset-x-2.5 -inset-y-1 rounded-full pointer-events-none"
                aria-hidden="true"
            ></span>
            <div
                class="heading-text-advance relative text-xs font-bold uppercase tracking-[0.2em]"
            >
                {heading}
            </div>
            <div
                class="heading-check-transient relative w-5 h-5 rounded-full bg-green-500 flex items-center justify-center flex-shrink-0"
            >
                <CorrectBadgePop active={true} seq={advanceSeq} />
            </div>
        </div>
    {/key}
{:else}
    <div
        class="text-xs font-bold text-primary uppercase tracking-[0.2em] opacity-80 flex-shrink-0 min-h-6 flex items-center"
    >
        {heading}
    </div>
{/if}

<style>
    .heading-pill-flash {
        animation: quiz-heading-pill 900ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    .heading-text-advance {
        color: var(--color-primary);
        opacity: 0.8;
        transform-origin: left center;
        animation: quiz-heading-advance 900ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    .heading-check-transient {
        animation: quiz-heading-check 1100ms ease-out both;
    }

    @keyframes quiz-heading-pill {
        0% {
            background-color: transparent;
            box-shadow: 0 0 0 0 transparent;
        }
        20% {
            background-color: color-mix(in srgb, var(--color-success) 16%, transparent);
            box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--color-success) 38%, transparent);
        }
        100% {
            background-color: transparent;
            box-shadow: 0 0 0 0 transparent;
        }
    }

    @keyframes quiz-heading-advance {
        0% {
            color: var(--color-primary);
            opacity: 0.8;
            transform: scale(1);
        }
        20% {
            color: var(--color-success);
            opacity: 1;
            transform: scale(1.06);
        }
        65% {
            color: var(--color-success);
            opacity: 1;
            transform: scale(1);
        }
        100% {
            color: var(--color-primary);
            opacity: 0.8;
            transform: scale(1);
        }
    }

    @keyframes quiz-heading-check {
        0% {
            transform: scale(0.6);
            opacity: 0;
        }
        14% {
            transform: scale(1.08);
            opacity: 1;
        }
        28%,
        68% {
            transform: scale(1);
            opacity: 1;
        }
        100% {
            transform: scale(0.85);
            opacity: 0;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .heading-pill-flash {
            animation: none;
            opacity: 0;
        }

        .heading-text-advance {
            animation: none;
        }

        .heading-check-transient {
            animation: none;
            opacity: 0;
        }
    }
</style>
