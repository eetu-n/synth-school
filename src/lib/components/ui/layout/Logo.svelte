<script lang="ts">
    let { class: className = "w-8 h-8" }: { class?: string } = $props();
</script>

<svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 32 32"
    class={className}
    aria-hidden="true"
>
    <rect width="32" height="32" rx="5" fill="var(--color-slate-900)" />
    <circle cx="7" cy="10" r="3" fill="var(--color-primary)" />
    <circle cx="16" cy="10" r="3" fill="var(--color-accent)" />
    <circle cx="25" cy="10" r="3" fill="var(--color-secondary)" />
    <rect x="4" y="19" width="6" height="9" rx="1" fill="var(--color-slate-100)" />
    <rect x="13" y="19" width="6" height="9" rx="1" fill="var(--color-slate-100)" />
    <rect x="22" y="19" width="6" height="9" rx="1" fill="var(--color-slate-100)" />
</svg>
