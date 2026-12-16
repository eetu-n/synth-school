import { browser } from '$app/environment';

export const COLOR_THEMES = [
    { id: '808', label: '808' },
    //{ id: 'minimoog', label: 'MiniD' },
    { id: 'juno-106', label: 'juno' },
    //{ id: 'tb-303', label: '909' },
    //{ id: 'vcs3', label: 'VCS 3' },
    //{ id: 'microwave', label: 'microwave' },
    //{ id: 'nord', label: 'Nordic' },
    //{ id: 'grandmother', label: 'Grandma' },
    //{ id: 'ms-20', label: 'MS-20' },
    //{ id: 'elektron', label: 'Electron' },
    //{ id: 'ppg-wave', label: 'Wave' },
    { id: 'microfreak', label: 'freak' },
    { id: 'op-1', label: 'op' }
] as const;
export type ColorThemeId = (typeof COLOR_THEMES)[number]['id'];

const DEFAULT_COLOR_THEME: ColorThemeId = '808';
const VALID_COLOR_THEMES = new Set<string>(COLOR_THEMES.map((t) => t.id));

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
    surface: '#23211e',
    grid: '#524d46',
    primary: '#ef4136',
    secondary: '#f5c42e',
    textPrimary: '#f2efe9',
    textSecondary: '#a39b90',
    signalActual: '#f5c42e',
    signalAliased: '#ff7a1a',
    passband: 'rgba(74, 222, 128, 0.8)',
    stopband: 'rgba(239, 65, 54, 0.8)',
    transitionband: 'rgba(245, 196, 46, 0.8)',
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
    colorTheme = $state<ColorThemeId>(DEFAULT_COLOR_THEME);
    colors = $state.raw<ThemeColors>(DEFAULT_COLORS);
    private initialized = false;

    init(): void {
        if (!browser || this.initialized) return;
        this.initialized = true;

        let candidate = document.documentElement.dataset.theme;
        if (!candidate) {
            try {
                candidate = localStorage.getItem('color-theme') ?? undefined;
            } catch {
                // Ignore storage restrictions
            }
        }
        this.colorTheme =
            candidate && VALID_COLOR_THEMES.has(candidate)
                ? (candidate as ColorThemeId)
                : DEFAULT_COLOR_THEME;
        document.documentElement.dataset.theme = this.colorTheme;

        this.darkMode = document.documentElement.classList.contains('dark');
        this.colors = readThemeColors();
    }

    setColorTheme(themeId: ColorThemeId): void {
        if (!VALID_COLOR_THEMES.has(themeId)) return;
        this.colorTheme = themeId;
        if (!browser) return;

        document.documentElement.dataset.theme = themeId;
        this.colors = readThemeColors();
        try {
            localStorage.setItem('color-theme', themeId);
        } catch {
            // Ignore storage restrictions
        }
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
