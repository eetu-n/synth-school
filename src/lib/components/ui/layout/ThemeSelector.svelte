<script lang="ts">
    import { COLOR_THEMES, themeState, type ColorThemeId } from "$lib/utils/theme.svelte";

    function handleChange(event: Event) {
        const value = (event.currentTarget as HTMLSelectElement).value as ColorThemeId;
        themeState.setColorTheme(value);
    }
</script>

<select
    value={themeState.colorTheme}
    onchange={handleChange}
    aria-label="Select theme"
    class="bg-white/10 hover:bg-white/15 text-white border border-white/15 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"
>
    {#each COLOR_THEMES as theme (theme.id)}
        <option value={theme.id} class="bg-header text-white">{theme.label}</option>
    {/each}
</select>
