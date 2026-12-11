<script lang="ts">
    import type { Snippet } from "svelte";

    let {
        roundKey,
        animate = false,
        children
    }: {
        roundKey: string;
        animate?: boolean;
        children: Snippet;
    } = $props();
</script>

{#key roundKey}
    <div class={animate ? "quiz-round-enter" : undefined}>
        {@render children()}
    </div>
{/key}

<style>
    .quiz-round-enter {
        animation: quiz-round-enter 340ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    @keyframes quiz-round-enter {
        0% {
            transform: translateX(28px);
            opacity: 0;
        }
        100% {
            transform: translateX(0);
            opacity: 1;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .quiz-round-enter {
            animation: none;
        }
    }
</style>
