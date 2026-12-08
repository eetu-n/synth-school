<script lang="ts">
    import { replaceState } from "$app/navigation";
    import { page } from "$app/stores";
    import Toggle from "$lib/components/ui/inputs/Toggle.svelte";
    import { getDevMode } from "$lib/utils/devMode.svelte";

    const devMode = getDevMode();

    function handleChange(checked: boolean) {
        devMode.setUnlocked(checked);
        if ($page.url.searchParams.has("dev")) {
            const nextUrl = new URL($page.url);
            nextUrl.searchParams.delete("dev");
            replaceState(nextUrl, $page.state);
        }
    }
</script>

<div
    class="flex items-center"
    style="--color-text-primary: #ffffff; --color-slider-track: rgba(255, 255, 255, 0.25);"
>
    <Toggle
        colored={true}
        aria-label="Unlock all navigation"
        bind:checked={() => devMode.unlocked, handleChange}
    >
        <span class="text-xs font-semibold uppercase tracking-wider text-gray-300 select-none whitespace-nowrap">
            Unlock Nav
        </span>
    </Toggle>
</div>
