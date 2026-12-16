<script lang="ts">
    import { browser, dev } from '$app/environment';
    import { page } from '$app/stores';
    import "../app.css"
    import AudioContextManager from "$lib/audio/framework/AudioContextManager.svelte";
    import MasterMixer from "$lib/components/audio/MasterMixer.svelte";
    import { audioState } from "$lib/audio/framework/audioState.svelte";
    import DevUnlockToggle from "$lib/components/ui/layout/DevUnlockToggle.svelte";
    import Logo from "$lib/components/ui/layout/Logo.svelte";
    import ThemeSelector from "$lib/components/ui/layout/ThemeSelector.svelte";
    import { studentProgress } from "$lib/curriculum/progress.svelte";
    import { createDevModeContext } from "$lib/utils/devMode.svelte";
    import { themeState } from "$lib/utils/theme.svelte";

    import closeIcon from '$lib/assets/angle-up.svg?raw';
    import sunIcon from '$lib/assets/sun.svg?raw';
    import moonIcon from '$lib/assets/moon.svg?raw';

    let { children } = $props();
    let headerExpanded = $state(true);

    const devMode = createDevModeContext($page.url.searchParams);

    $effect(() => {
        devMode.syncFromSearchParams($page.url.searchParams);
    });

    $effect(() => {
        themeState.init();
    });

    $effect(() => {
        studentProgress.init();
    });

    $effect(() => {
        studentProgress.markLessonVisited($page.url.pathname);
    });

    $effect(() => {
        if (!browser) return;

        const preventGesture = (event: Event) => event.preventDefault();
        const preventMultiTouch = (event: TouchEvent) => {
            if (event.touches.length > 1) event.preventDefault();
        };
        const preventCtrlWheel = (event: WheelEvent) => {
            if (event.ctrlKey) event.preventDefault();
        };

        document.addEventListener('gesturestart', preventGesture, { passive: false });
        document.addEventListener('gesturechange', preventGesture, { passive: false });
        document.addEventListener('touchmove', preventMultiTouch, { passive: false });
        document.addEventListener('wheel', preventCtrlWheel, { passive: false });

        return () => {
            document.removeEventListener('gesturestart', preventGesture);
            document.removeEventListener('gesturechange', preventGesture);
            document.removeEventListener('touchmove', preventMultiTouch);
            document.removeEventListener('wheel', preventCtrlWheel);
        };
    });
</script>

<svelte:head>
    <title>Synth School</title>
</svelte:head>

<div class="flex flex-col h-full w-full relative">
    <header 
        class="flex-shrink-0 relative bg-header text-white border-b border-white/10 shadow-md z-10 transition-all duration-300 ease-in-out overflow-hidden"
        class:h-16={headerExpanded}
        class:h-0={!headerExpanded}
        class:border-b-0={!headerExpanded}
    >
        <div class="py-4 px-2 sm:px-6 h-full">
            <div class="flex items-center justify-between gap-2 sm:gap-6 h-full">
                <div class="flex items-center gap-2 sm:gap-6">
                    <a href="/" class="flex-shrink-0 transition-transform hover:scale-110 px-2" aria-label="Go to home page">
                        <Logo class="w-8 h-8" />
                    </a>
                    {#if browser}
                        <AudioContextManager />
                        {#if audioState.context}
                            <MasterMixer />
                        {/if}
                    {/if}
                </div>

                <div class="flex items-center gap-3">
                    {#if dev}
                        <DevUnlockToggle />
                    {/if}
                    {#if themeState.selectorUnlocked}
                        <ThemeSelector />
                    {/if}
                    <button 
                        onclick={() => themeState.toggle()}
                        class="touch-manipulation p-2 rounded-full transition-colors duration-200 bg-transparent text-gray-300 hover:bg-white/10"
                        aria-label="Toggle dark mode"
                    >
                        <div class="w-5 h-5 fill-current text-white">
                            {#if themeState.darkMode}
                                {@html sunIcon}
                            {:else}
                                {@html moonIcon}
                            {/if}
                        </div>
                    </button>
                </div>
            </div>
        </div>
    </header>

    <button 
        class="absolute right-2 bg-header text-white border border-white/10 border-t-0 rounded-bl-md rounded-br-md cursor-pointer p-0 px-3 z-[101] transition-all duration-300 ease-in-out h-auto min-h-0"
        class:top-16={headerExpanded}
        class:top-0={!headerExpanded}
        onclick={() => headerExpanded = !headerExpanded}
        aria-label="Toggle Header"
    >
        <div 
            class="flex items-center justify-center transition-transform duration-300 ease fill-current text-white"
            class:rotate-180={!headerExpanded}
        >
            <div class="w-3.5 h-3.5">
                {@html closeIcon}
            </div>
        </div>
    </button>

    <div class="flex-grow overflow-y-auto relative flex flex-col min-h-0">
        {@render children()}
    </div>
</div>