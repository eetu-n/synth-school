import { browser } from '$app/environment';

export interface ThemeColors {
    surface: string;
    grid: string;
    primary: string;
    secondary: string;
    textPrimary: string;
    textSecondary: string;
    signalActual: string;
    signalAliased: string;
    passband: string;
    stopband: string;
    transitionband: string;
}

const DEFAULT_COLORS: ThemeColors = {
    surface: '#1e293b',
    grid: '#475569',
    primary: '#2dd4bf',
    secondary: '#fb923c',
    textPrimary: '#f1f5f9',
    textSecondary: '#94a3b8',
    signalActual: '#fb923c',
    signalAliased: '#60a5fa',
    passband: 'rgba(45, 212, 191, 0.8)',
    stopband: 'rgba(248, 113, 113, 0.8)',
    transitionband: 'rgba(250, 204, 21, 0.8)',
};

function readCssVar(style: CSSStyleDeclaration, name: string): string {
    return style.getPropertyValue(name).trim();
}

function readThemeColors(): ThemeColors {
    if (!browser) return DEFAULT_COLORS;

    const style = getComputedStyle(document.documentElement);
    const primary = readCssVar(style, '--color-primary') || DEFAULT_COLORS.primary;
    const signalActual = readCssVar(style, '--color-signal-actual') || primary;

    return {
        surface: readCssVar(style, '--color-surface') || DEFAULT_COLORS.surface,
        grid: readCssVar(style, '--color-grid') || readCssVar(style, '--color-border') || DEFAULT_COLORS.grid,
        primary,
        secondary: readCssVar(style, '--color-secondary') || signalActual,
        textPrimary: readCssVar(style, '--color-text-primary') || DEFAULT_COLORS.textPrimary,
        textSecondary: readCssVar(style, '--color-text-secondary') || DEFAULT_COLORS.textSecondary,
        signalActual,
        signalAliased: readCssVar(style, '--color-signal-aliased') || DEFAULT_COLORS.signalAliased,
        passband: readCssVar(style, '--color-passband') || DEFAULT_COLORS.passband,
        stopband: readCssVar(style, '--color-stopband') || DEFAULT_COLORS.stopband,
        transitionband: readCssVar(style, '--color-transitionband') || DEFAULT_COLORS.transitionband,
    };
}

class ThemeState {
    darkMode = $state(true);
    colors = $state.raw<ThemeColors>(DEFAULT_COLORS);
    private initialized = false;

    init(): void {
        if (!browser || this.initialized) return;
        this.initialized = true;
        this.darkMode = document.documentElement.classList.contains('dark');
        this.colors = readThemeColors();
    }

    toggle(): void {
        this.setDarkMode(!this.darkMode);
    }

    setDarkMode(dark: boolean): void {
        this.darkMode = dark;
        if (!browser) return;

        document.documentElement.classList.toggle('dark', dark);
        this.colors = readThemeColors();
        try {
            localStorage.setItem('theme', dark ? 'dark' : 'light');
        } catch {
            // Ignore storage restrictions
        }
    }
}

export const themeState = new ThemeState();
