<script lang="ts">
    import leftIcon from "$lib/assets/angles-left.svg?raw";
    import rightIcon from "$lib/assets/angles-right.svg?raw";

    interface Props {
        prev?: string | null;
        next?: string | null;
        isLast?: boolean;
        compact?: boolean;
        nextClass?: string;
        class?: string;
    }

    let {
        prev,
        next,
        isLast = false,
        compact = false,
        nextClass,
        class: className = "py-4"
    }: Props = $props();
</script>

<div class="flex justify-between items-center {className}">
    {#if prev}
        <a
            href={prev}
            class="pointer-events-auto p-2 text-text-primary hover:bg-black/5 dark:hover:bg-white/5 rounded transition-colors"
            aria-label="Previous Lesson"
        >
            <span class="w-6 h-6 block">{@html leftIcon}</span>
        </a>
    {:else}
        <div
            class="pointer-events-auto p-2 text-text-secondary opacity-30 cursor-not-allowed"
            aria-hidden="true"
        >
            <span class="w-6 h-6 block">{@html leftIcon}</span>
        </div>
    {/if}

    {#if next}
        {#if isLast && !compact}
            <a
                href={next}
                class="pointer-events-auto btn btn-primary hover:no-underline"
            >
                Finish Lesson
            </a>
        {:else}
            <a
                href={next}
                class="pointer-events-auto p-2 text-text-primary hover:bg-black/5 dark:hover:bg-white/5 rounded transition-colors {nextClass}"
                aria-label={isLast ? "Finish Lesson" : "Next Lesson"}
            >
                <span class="w-6 h-6 block">{@html rightIcon}</span>
            </a>
        {/if}
    {:else}
        <div
            class="pointer-events-auto p-2 text-text-secondary opacity-30 cursor-not-allowed"
            aria-hidden="true"
        >
            <span class="w-6 h-6 block">{@html rightIcon}</span>
        </div>
    {/if}
</div>
